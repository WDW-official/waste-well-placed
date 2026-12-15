import { processRefunds } from "@/lib/refunds";
import { releaseExpiredHolds } from "@/lib/slot-holds";
import { connectDB } from "@/lib/db";

import { hashToken, requireCondition } from "@/lib/operations/security";
import { maintainDrivers } from "@/lib/operations/driver-maintenance";
import { deliverNotifications } from "@/lib/operations/events";
import { errorResponse, ok } from "@/lib/http";
async function authenticate(req: Request) {
  requireCondition(
    process.env.CRON_SECRET &&
      req.headers.get("authorization") &&
      hashToken(req.headers.get("authorization")!) ===
        hashToken(`Bearer ${process.env.CRON_SECRET}`),
    "Not permitted",
    403,
  );
  await connectDB();
}
export const maxDuration = 60;
// Daily driver checks are independent of the externally scheduled financial worker.
export async function GET(req: Request) {
  try {
    await authenticate(req);
    return ok({ expiredOffers: await maintainDrivers() });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(req: Request) {
  try {
    await authenticate(req);
    await releaseExpiredHolds();
    const expired = await maintainDrivers();
    return ok({
      expiredOffers: expired,
      delivered: await deliverNotifications(),
      refundsProcessed: await processRefunds(),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
