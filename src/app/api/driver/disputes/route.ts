import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Assignment, Issue, Payout } from "@/lib/operations/models";
import { objectId } from "@/lib/operations/validation";
import { requireUser, requireCondition } from "@/lib/operations/security";
import { audit, notifyStaff } from "@/lib/operations/events";
import { ensureSameOrigin, fail, ok, errorResponse } from "@/lib/http";
export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await requireUser();
    requireCondition(
      user.role === "driver" && !user.driverPasswordPending,
      "Driver account required",
      403,
    );
    const { id, note } = z
      .object({ id: objectId, note: z.string().trim().min(5).max(2000) })
      .parse(await req.json());
    const db = await connectDB();
    await db.connection.transaction(async (session) => {
      const payout = await Payout.findOne({
        _id: id,
        driverId: user.id,
      }).session(session);
      requireCondition(
        payout &&
          (await Assignment.exists({
            _id: payout.assignmentId,
            driverId: user.id,
            acceptedAt: { $exists: true },
          }).session(session)),
        "Earnings record unavailable",
        404,
      );
      requireCondition(
        !(await Issue.exists({ payoutId: id, status: "open" }).session(
          session,
        )),
        "This payment already has an open query.",
        409,
      );
      const [issue] = await Issue.create(
        [
          {
            payoutId: id,
            bookingId: payout.bookingId,
            openedBy: user.id,
            kind: "payment_query",
            note,
            dueAt: new Date(Date.now() + 86400000),
          },
        ],
        { session },
      );
      await audit(
        user.id,
        "driver.payment_query",
        String(payout.bookingId),
        { issueId: issue._id },
        session,
      );
      await notifyStaff(
        "payment_query:" + issue._id,
        "payment_query",
        id,
        note,
        "/admin/jobs/" + payout.bookingId,
        session,
      );
    });
    return ok({ saved: true });
  } catch (e) {
    return errorResponse(e);
  }
}
