import { ukPhone } from "@/lib/uk-phone";
import { z } from "zod";
import { getSession, isStaff } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Booking } from "@/lib/models";
import { ensureSameOrigin, ok, fail, errorResponse } from "@/lib/http";
import mongoose from "mongoose";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getSession();
    if (!user) return fail("Unauthorised", 401);
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return fail("Invalid booking", 400);
    await connectDB();
    const b = await Booking.findById(id).lean();
    if (!b) return fail("Not found", 404);
    if (
      String(b.userId) !== user.id &&
      !isStaff(user.role) &&
      !(user.role === "crew" && String(b.assignedCrewId) === user.id)
    )
      return fail("Forbidden", 403);
    return ok({
      booking: isStaff(user.role)
        ? b
        : {
            id: String(b._id),
            reference: b.reference,
            status: b.status,
            paymentStatus: b.paymentStatus,
            scheduledAt: b.scheduledAt,
            address: b.address,
            price: b.price,
            events: b.events.map((event) => ({
              status: event.status,
              at: event.at,
            })),
          },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await getSession();
    if (!user) return fail("Unauthorised", 401);
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return fail("Invalid booking", 400);
    const data = z
      .object({
        name: z.string().trim().min(2).max(100),
        phone: ukPhone,
        notes: z.string().trim().max(500),
      })
      .strict()
      .parse(await req.json());
    await connectDB();
    const now = new Date();
    const changed = await Booking.updateOne(
      {
        _id: id,
        userId: user.id,
        status: "pending_payment",
        paymentStatus: "pending",
        slotReleasedAt: { $exists: false },
        $or: [
          { checkoutExpiresAt: { $gt: now } },
          {
            checkoutExpiresAt: { $exists: false },
            createdAt: { $gt: new Date(now.getTime() - 3600000) },
          },
        ],
      },
      {
        $set: {
          "contact.name": data.name,
          "contact.phone": data.phone,
          "address.notes": data.notes,
        },
      },
    );
    if (!changed.matchedCount)
      return fail(
        "This booking is no longer available for editing. Refresh to see its status.",
        409,
      );
    return ok({ updated: true });
  } catch (error) {
    return errorResponse(error);
  }
}
