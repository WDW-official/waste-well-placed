import type Stripe from "stripe";
import { connectDB } from "@/lib/db";
import { Payment, Booking } from "@/lib/models";
import { audit, notify, notifyStaff } from "@/lib/operations/events";

// Only pass sessions from a verified webhook or a server-side Stripe lookup.
export async function confirmCheckout(
  checkout: Stripe.Checkout.Session,
  eventId?: string,
) {
  if (!checkout.metadata?.bookingId || checkout.payment_status !== "paid")
    return;
  const bookingId = checkout.metadata.bookingId;
  const db = await connectDB();
  await db.connection.transaction(async (session) => {
    const payment = await Payment.findOne({
      providerRef: checkout.id,
      bookingId,
    }).session(session);
    if (
      !payment ||
      payment.provider !== "stripe" ||
      !checkout.amount_total ||
      payment.amountMinor !== checkout.amount_total ||
      checkout.currency !== "gbp"
    )
      throw Error("Payment mismatch");
    const changed = await Booking.findOneAndUpdate(
      {
        _id: bookingId,
        paymentStatus: "pending",
        status: "pending_payment",
        slotReleasedAt: { $exists: false },
        "price.totalMinor": checkout.amount_total,
      },
      {
        $set: {
          paymentStatus: "paid",
          paidMinor: checkout.amount_total,
          status: "confirmed",
        },
        $inc: { version: 1 },
        $push: {
          events: {
            status: "confirmed",
            at: new Date(),
            note: "Stripe payment verified",
          },
        },
      },
      { new: true, session },
    );
    await Payment.updateOne(
      { _id: payment._id },
      {
        $set: {
          status: "paid",
          verifiedAt: new Date(),
          ...(eventId ? { rawEventId: eventId } : {}),
          providerIntentId:
            typeof checkout.payment_intent === "string"
              ? checkout.payment_intent
              : checkout.payment_intent?.id,
        },
      },
      { session },
    );
    if (!changed) {
      const late = await Booking.findOneAndUpdate(
        {
          _id: bookingId,
          paymentStatus: "pending",
          slotReleasedAt: { $exists: true },
          "price.totalMinor": checkout.amount_total,
        },
        {
          $set: {
            paymentStatus: "paid",
            paidMinor: checkout.amount_total,
            status: "payment_review",
          },
          $inc: { version: 1 },
          $push: {
            events: {
              status: "payment_review",
              at: new Date(),
              note: "Payment arrived after the slot was released; staff must arrange collection or refund.",
            },
          },
        },
        { new: true, session },
      );
      if (!late) {
        const settled = await Booking.exists({
          _id: bookingId,
          paymentStatus: { $in: ["paid", "refunded"] },
          "price.totalMinor": checkout.amount_total,
        }).session(session);
        if (!settled) throw Error("Booking does not match checkout");
      }
      if (late) {
        await notifyStaff(
          `booking:${bookingId}:late-payment`,
          "late_payment",
          late.reference ?? bookingId,
          "Payment arrived after capacity was released. Review for a new slot or refund.",
          `/admin/jobs/${bookingId}`,
          session,
        );
        await notify(
          {
            key: `booking:${bookingId}:payment-review`,
            event: "payment_review",
            reference: late.reference ?? bookingId,
            recipientId: String(late.userId),
            subject: "Your payment needs a collection review",
            message:
              "We received your payment after the reservation ended. Our team will contact you to arrange a collection or refund.",
            href: `/account/bookings/${bookingId}`,
          },
          session,
        );
      }
      return;
    }
    await audit(
      "stripe",
      "payment.verified",
      bookingId,
      eventId
        ? { eventId }
        : { checkoutId: checkout.id, source: "stripe_lookup" },
      session,
    );
    await notify(
      {
        key: `booking:${bookingId}:paid`,
        event: "booking_confirmed",
        reference: changed.reference ?? bookingId,
        recipientId: String(changed.userId),
        subject: "Your collection is confirmed",
        message: `Your payment for ${changed.reference} has been verified. Your collection is in the dispatch queue.`,
        href: `/account/bookings/${bookingId}`,
      },
      session,
    );
    await notifyStaff(
      `booking:${bookingId}:paid`,
      "paid_unassigned",
      changed.reference ?? bookingId,
      "Paid collection is ready for load planning and dispatch.",
      `/admin/jobs/${bookingId}`,
      session,
    );
  });
}
