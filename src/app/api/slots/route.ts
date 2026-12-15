import { londonDate, slotsForDate } from "@/lib/collection-slots";
import { connectDB } from "@/lib/db";
import { Slot } from "@/lib/models";
import { postcode } from "@/lib/validation";
import { ok, fail, errorResponse } from "@/lib/http";
import { releaseExpiredHolds } from "@/lib/slot-holds";
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    postcode.parse(p.get("postcode") || "");
    const date = p.get("date") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Choose a valid date");
    const day = new Date(`${date}T00:00:00Z`);
    if (
      !Number.isFinite(day.getTime()) ||
      day.toISOString().slice(0, 10) !== date ||
      date < londonDate()
    )
      return fail("Choose a future date");
    await connectDB();
    await releaseExpiredHolds();
    const end = new Date(day.getTime() + 86400000);
    // A configured day stays authoritative even if every slot is disabled or full.
    const configured = await Slot.exists({
      start: { $lt: end },
      $or: [{ start: { $gte: day } }, { end: { $gt: day } }],
    });
    if (!configured) {
      const windows = slotsForDate(date).filter((s) => s.start > new Date());
      if (windows.length) {
        await Slot.bulkWrite(
          windows.map((slot) => ({
            updateOne: {
              filter: { zoneId: null, start: slot.start },
              update: { $setOnInsert: { ...slot, reservedCount: 0, active: true } },
              upsert: true,
              timestamps: false,
            },
          })),
        );
      }
    }
    const found = await Slot.find({
      start: { $gte: day, $lt: end, $gt: new Date() },
      active: true,
      $expr: { $lt: ["$reservedCount", "$capacity"] },
    })
      .sort({ start: 1 })
      .lean();
    return ok({
      slots: found.map((s) => ({
        id: String(s._id),
        start: s.start,
        end: s.end,
        remaining: s.capacity - s.reservedCount,
      })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
