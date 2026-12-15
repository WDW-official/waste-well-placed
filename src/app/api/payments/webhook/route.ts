import { confirmCheckout } from "@/lib/checkout-payment";
import { expireUnpaidBooking } from "@/lib/slot-holds";
import { stripeClient } from "@/lib/stripe";
import { connectDB } from "@/lib/db";
import { Payment, Booking } from "@/lib/models";
import { RefundRequest } from "@/lib/workflow-models";
import { Payout, ProviderEvent } from "@/lib/operations/models";
import { audit, notifyStaff } from "@/lib/operations/events";
export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET)
    return new Response("Webhook not configured", { status: 400 });
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(
      await req.text(),
      signature,
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  try {
    const db = await connectDB();
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      await confirmCheckout(event.data.object, event.id);
    }
    if (event.type === "checkout.session.expired") {
      const checkout = event.data.object;
      const payment = await Payment.findOne({ providerRef: checkout.id });
      if (payment) await expireUnpaidBooking(String(payment.bookingId));
    }
    if (event.type === "charge.refunded") {
      const charge = event.data.object;
      const intent =
        typeof charge.payment_intent === "string"
          ? charge.payment_intent
          : charge.payment_intent?.id;
      await db.connection.transaction(async (session) => {
        await ProviderEvent.create([{ eventId: event.id, type: event.type }], {
          session,
        });
        const payment = await Payment.findOne({
          providerIntentId: intent,
        }).session(session);
        if (!payment) return;
        const refundedIds =
          charge.refunds?.data
            .filter((refund) => refund.status === "succeeded")
            .map((refund) => refund.id) ?? [];
        if (refundedIds.length)
          await RefundRequest.updateMany(
            {
              bookingId: payment.bookingId,
              providerRef: { $in: refundedIds },
              status: { $in: ["submitted", "sending"] },
            },
            { $set: { status: "confirmed" } },
            { session },
          );
        const changed = await Booking.findOneAndUpdate(
          {
            _id: payment.bookingId,
            refundsMinor: { $lt: charge.amount_refunded },
          },
          {
            $set: {
              refundsMinor: charge.amount_refunded,
              ...(charge.refunded ? { paymentStatus: "refunded" } : {}),
            },
            $inc: { version: 1 },
          },
          { session, new: true },
        );
        if (!changed) return;
        await Payout.updateMany(
          { bookingId: changed._id, status: { $ne: "paid" } },
          {
            $set: {
              status: "held",
              holdReason: "Customer refund requires settlement review",
            },
          },
          { session },
        );
        await audit(
          "stripe",
          "payment.refunded",
          String(changed._id),
          { eventId: event.id, refundedMinor: charge.amount_refunded },
          session,
        );
        await notifyStaff(
          `payment:${event.id}`,
          "payment_refunded",
          changed.reference ?? String(changed._id),
          "Stripe confirmed a refund for this collection. Review the payment and any associated payout.",
          `/admin/jobs/${changed._id}`,
          session,
          "finance",
        );
      });
    }
    if (
      event.type === "charge.dispute.created" ||
      event.type === "charge.dispute.closed"
    ) {
      const dispute = event.data.object;
      const intent =
        typeof dispute.payment_intent === "string"
          ? dispute.payment_intent
          : dispute.payment_intent?.id;
      await db.connection.transaction(async (session) => {
        await ProviderEvent.create([{ eventId: event.id, type: event.type }], {
          session,
        });
        const payment = await Payment.findOne({
          providerIntentId: intent,
        }).session(session);
        if (!payment) return;
        await Booking.updateOne(
          { _id: payment.bookingId },
          {
            $set: {
              chargebackMinor: dispute.status === "won" ? 0 : dispute.amount,
            },
          },
          { session },
        );
        await Payout.updateMany(
          { bookingId: payment.bookingId, status: { $ne: "paid" } },
          {
            $set: {
              status: "held",
              holdReason: "Payment dispute requires finance review",
            },
          },
          { session },
        );
        await audit(
          "stripe",
          `payment.${event.type}`,
          String(payment.bookingId),
          { eventId: event.id, status: dispute.status },
          session,
        );
        const closed = event.type === "charge.dispute.closed";
        await notifyStaff(
          `payment:${event.id}`,
          closed ? "payment_dispute_closed" : "payment_dispute_opened",
          String(payment.bookingId),
          closed
            ? `Stripe closed this payment dispute with status ${dispute.status}. Review the collection before settling the payout.`
            : "Stripe opened a payment dispute on this collection. Review the payment before settling the payout.",
          `/admin/jobs/${payment.bookingId}`,
          session,
          "finance",
        );
      });
    }
    return new Response("OK");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 11000)
      return new Response("OK");
    return new Response("Unable to process event; retry later", {
      status: 500,
    });
  }
}
