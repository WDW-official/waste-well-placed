import { connectDB } from "@/lib/db";
import { Booking, Payment } from "@/lib/models";
import { confirmCheckout } from "@/lib/checkout-payment";
import { stripeClient } from "@/lib/stripe";
import { ensureSameOrigin, errorResponse, fail, ok } from "@/lib/http";
import { rateLimit } from "@/lib/operations/rate-limit";
import { requireUser } from "@/lib/operations/security";
import { backoffice } from "@/lib/operations/policy";
import { objectId } from "@/lib/operations/validation";

export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await requireUser();
    const bookingId = objectId.parse((await req.json()).bookingId);
    await connectDB();
    const booking = await Booking.findOne({
      _id: bookingId,
      ...(backoffice(user.role) ? {} : { userId: user.id }),
    })
      .select("paymentStatus price.totalMinor")
      .lean();
    if (!booking) return fail("Booking not found", 404);
    if (booking.paymentStatus !== "pending")
      return ok({ paymentStatus: booking.paymentStatus });

    const payment = await Payment.findOne({
      bookingId,
      provider: "stripe",
    }).lean();
    if (!payment?.providerRef)
      return fail("No Stripe checkout has been started for this booking.", 409);
    await rateLimit(req, `verify-checkout:${user.id}:${booking._id}`, 15, 60);
    let checkout;
    try {
      checkout = await stripeClient().checkout.sessions.retrieve(
        payment.providerRef,
        {
          expand: ["payment_intent.latest_charge"],
        },
      );
    } catch {
      return fail(
        "Unable to check Stripe. Check the server’s Stripe read permissions and try again.",
        502,
      );
    }
    if (
      checkout.id !== payment.providerRef ||
      checkout.metadata?.bookingId !== String(booking._id) ||
      checkout.currency !== "gbp" ||
      checkout.amount_total !== payment.amountMinor ||
      checkout.amount_total !== booking.price?.totalMinor
    )
      return fail("Stripe checkout details do not match this booking.", 409);
    if (checkout.payment_status !== "paid")
      return ok({
        paymentStatus: "pending",
        expired: checkout.status === "expired",
      });

    const intent = checkout.payment_intent;
    const charge = intent && typeof intent !== "string" && intent.latest_charge;
    if (!charge || typeof charge === "string")
      return fail(
        "Stripe charge details are unavailable. Check Stripe read permissions.",
        502,
      );
    if (charge.amount_refunded || charge.disputed)
      return fail(
        "This charge needs a refund or dispute review before confirmation.",
        409,
      );
    await confirmCheckout(checkout);
    const updated = await Booking.findById(bookingId)
      .select("paymentStatus")
      .lean();
    return ok({ paymentStatus: updated?.paymentStatus });
  } catch (error) {
    return errorResponse(error);
  }
}
