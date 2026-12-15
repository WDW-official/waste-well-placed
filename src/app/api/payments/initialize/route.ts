import { paymentDeadline } from "@/lib/booking-payment";
import { getSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Booking, Payment } from "@/lib/models";
import { stripeClient } from "@/lib/stripe";
import { z } from "zod";
import { ok, fail, errorResponse, ensureSameOrigin } from "@/lib/http";
export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await getSession();
    if (!user) return fail("Login required", 401);
    const { bookingId } = z
      .object({ bookingId: z.string().regex(/^[a-f0-9]{24}$/i) })
      .parse(await req.json());
    await connectDB();
    const booking = await Booking.findOne({ _id: bookingId, userId: user.id });
    if (!booking) return fail("Booking not found", 404);
    const expiresAt = paymentDeadline(booking);
    if (!expiresAt || expiresAt.getTime() <= Date.now())
      return fail(
        "This reservation is no longer payable. Check your booking status.",
        409,
      );
    if (!booking.price?.totalMinor || booking.price.totalMinor < 50)
      return fail("Invalid amount", 422);

    const previous = await Payment.findOne({ bookingId }).lean();
    if (previous) {
      if (
        previous.provider !== "stripe" ||
        !previous.providerRef ||
        previous.amountMinor !== booking.price.totalMinor ||
        previous.status !== "pending"
      )
        return fail("This payment needs review. Please contact us.", 409);
      // The minimum window for creating a session does not prevent resuming an open one.
      const checkout = await stripeClient().checkout.sessions.retrieve(
        previous.providerRef,
      );
      if (
        checkout.id !== previous.providerRef ||
        checkout.metadata?.bookingId !== String(booking._id) ||
        checkout.currency !== "gbp" ||
        checkout.amount_total !== previous.amountMinor
      )
        return fail("Checkout details do not match this booking.", 409);
      if (checkout.payment_status === "paid")
        return ok({ confirmReference: booking.reference });
      if (
        checkout.status === "expired" ||
        checkout.expires_at * 1000 <= Date.now()
      )
        return fail(
          "This checkout has expired. Please start a new booking.",
          409,
        );
      if (
        checkout.status !== "open" ||
        checkout.payment_status !== "unpaid" ||
        !checkout.url
      )
        return fail(
          "Payment is being processed. Check your booking again shortly.",
          409,
        );
      return ok({ url: checkout.url });
    }
    if (expiresAt.getTime() < Date.now() + 30 * 60_000)
      return fail(
        "The payment window is closing. Reserve a new slot to restart checkout.",
        409,
      );
    const stripe = stripeClient();
    const root = (
      process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin
    ).replace(/\/$/, "");
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        expires_at: Math.floor(expiresAt.getTime() / 1000),
        customer_email: user.email,
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "gbp",
              product_data: {
                name: `Waste Well Placed collection ${booking.reference}`,
              },
              unit_amount: booking.price.totalMinor,
            },
            quantity: 1,
          },
        ],
        metadata: {
          bookingId: String(booking.id),
          reference: booking.reference ?? String(booking._id),
        },
        success_url: `${root}/book/confirmation/${booking.reference}?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${root}/account/bookings/${booking.id}`,
      },
      { idempotencyKey: `wwp_checkout_${bookingId}` },
    );
    await Payment.updateOne(
      { bookingId: booking.id },
      {
        $setOnInsert: {
          bookingId: booking.id,
          provider: "stripe",
          providerRef: session.id,
          amountMinor: booking.price.totalMinor,
          status: "pending",
        },
      },
      { upsert: true },
    );
    return ok({ url: session.url });
  } catch (e) {
    return errorResponse(e);
  }
}
