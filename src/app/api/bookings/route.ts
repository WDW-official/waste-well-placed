import { blankOrUKPhone } from "@/lib/uk-phone";
import { bookingSchema } from "@/lib/validation";
import { getSession } from "@/lib/auth";
import { findZone } from "@/lib/coverage";
import { quotePrice } from "@/lib/catalog";
import { connectDB } from "@/lib/db";
import { Booking, Hold, Slot, Audit } from "@/lib/models";
import { attachPhotos } from "@/lib/operations/assets";
import { notifyStaff } from "@/lib/operations/events";
import { getLoad } from "@/lib/constants";
import { requireCondition } from "@/lib/operations/security";
import { hashToken } from "@/lib/operations/security";
import { newRef } from "@/lib/utils";
import { ok, errorResponse, fail, ensureSameOrigin } from "@/lib/http";
export async function GET() {
  const user = await getSession();
  if (!user) return fail("Authentication required", 401);
  await connectDB();
  const rows = await Booking.find({ userId: user.id })
    .sort({ createdAt: -1 })
    .limit(100)
    .select(
      "reference status paymentStatus scheduledAt price createdAt address",
    )
    .lean();
  return ok({ bookings: rows.map((b) => ({ ...b, id: String(b._id) })) });
}
export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await getSession();
    if (!user) return fail("Log in or register before checkout", 401);
    const data = bookingSchema.parse(await req.json());
    if (
      !data.contact &&
      user.phone &&
      !blankOrUKPhone.safeParse(user.phone).success
    )
      return fail(
        "Update your profile with a valid UK phone number before booking.",
        422,
      );
    if (
      data.contact &&
      data.contact.email.toLowerCase() !== user.email.toLowerCase()
    )
      return fail("Sign in with the email on your booking to continue.", 403);
    if (
      data.postcode.replace(/\s/g, "") !==
      data.address.postcode.replace(/\s/g, "")
    )
      return fail("Postcode mismatch", 422);
    await connectDB();
    const requestHash = hashToken(
      JSON.stringify({
        kind: data.kind,
        postcode: data.postcode,
        load: data.kind === "load" ? data.loadKey : null,
        items:
          data.kind === "items"
            ? [...data.items].sort((a, b) => a.key.localeCompare(b.key))
            : null,
        address: data.address,
        slotId: data.slotId,
        holdId: data.holdId,
        stairs: data.stairs,
        longCarry: data.longCarry,
        specialHandling: data.specialHandling,
      }),
    );
    const prior = await Booking.findOne({
      idempotencyKey: data.idempotencyKey,
      userId: user.id,
    });
    if (prior && prior.requestHash && prior.requestHash !== requestHash)
      return fail(
        "This checkout belongs to another booking. Reserve a new slot to continue.",
        409,
      );
    if (prior && ["expired", "cancelled"].includes(prior.status))
      return fail(
        "This booking expired or was cancelled. Choose a new slot.",
        409,
      );
    if (prior)
      return ok({
        bookingId: String(prior._id),
        reference: prior.reference,
        existing: true,
      });
    const zone = await findZone(data.postcode);
    if (data.specialHandling)
      return fail("Special waste needs manual review", 422);
    const hold = await Hold.findOne({
      _id: data.holdId,
      userId: user.id,
      slotId: data.slotId,
      status: "active",
      expiresAt: { $gt: new Date() },
    });
    if (!hold)
      return fail(
        "Slot hold is missing or expired. Please choose a new slot.",
        409,
      );
    const slot = await Slot.findOne({
      _id: data.slotId,
      start: { $gt: new Date() },
      active: true,
    });
    if (!slot) return fail("Slot is no longer available", 409);
    const estimate = await quotePrice(data, zone?.surchargeMinor ?? 0);
    const load = data.kind === "load" ? getLoad(data.loadKey) : undefined;
    const db = await connectDB();
    const booked = await db.connection.transaction(async (session) => {
      const claimed = await Hold.updateOne(
        { _id: hold._id, status: "active", expiresAt: { $gt: new Date() } },
        { $set: { status: "consumed" } },
        { session },
      );
      requireCondition(
        claimed.modifiedCount,
        "This slot hold was already used or expired",
        409,
      );
      const [booked] = await Booking.create(
        [
          {
            reference: newRef(),
            userId: user.id,
            organizationId: user.organizationId || undefined,
            requestHash,
            checkoutExpiresAt: new Date(Date.now() + 3600_000),
            kind: data.kind,
            source: data.kind,
            wasteType: load?.wasteType ?? "mixed",
            expectedWeightKg: data.kind === "load" ? load?.weight : undefined,
            // Customer load sizes are cubic yards; dispatch capacity is m³.
            expectedVolumeM3: load
              ? Number((load.volume * 0.764554858).toFixed(3))
              : undefined,
            items: estimate.lines.map((x, i) => ({
              key: data.kind === "items" ? data.items[i]?.key : data.loadKey,
              title: x.title,
              qty: x.qty,
              unitMinor: x.unitMinor,
            })),
            contact: data.contact ?? {
              name: user.name,
              email: user.email,
              phone: user.phone,
            },
            photos: data.photos,
            loadKey: data.kind === "load" ? data.loadKey : null,
            address: data.address,
            slotId: slot._id,
            holdId: hold._id,
            scheduledAt: slot.start,
            stairs: data.stairs,
            longCarry: data.longCarry,
            price: estimate,
            paymentStatus: "pending",
            status: "pending_payment",
            events: [
              { status: "pending_payment", at: new Date(), by: user.id },
            ],
            idempotencyKey: data.idempotencyKey,
          },
        ],
        { session },
      );
      await attachPhotos(
        data.photos ?? [],
        user.id,
        { bookingId: String(booked._id) },
        session,
      );
      await Audit.create(
        [
          {
            actorId: user.id,
            action: "booking.created",
            entity: "booking",
            entityId: String(booked.id),
          },
        ],
        { session },
      );
      await notifyStaff(
        `booking:${booked._id}:created`,
        "booking_created",
        booked.reference ?? "",
        "A collection has been created and is awaiting payment.",
        `/admin/jobs/${booked._id}`,
        session,
      );
      return booked;
    });
    return ok(
      {
        bookingId: String(booked.id),
        reference: booked.reference,
        totalMinor: estimate.totalMinor,
      },
      201,
    );
  } catch (e) {
    if (e instanceof Error && e.message.includes("E11000"))
      return fail("Booking already created; refresh your account", 409);
    return errorResponse(e);
  }
}
