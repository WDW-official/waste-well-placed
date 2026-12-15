import { z } from "zod";
import { connectDB } from "@/lib/db";
import { ensureSameOrigin, errorResponse, fail, ok } from "@/lib/http";
import { getResendConfig } from "@/lib/notifications";
import { deliverNotifications } from "@/lib/operations/events";
import { Notification } from "@/lib/operations/models";
import {
  hashToken,
  requireCondition,
  requireUser,
} from "@/lib/operations/security";
import { objectId } from "@/lib/operations/validation";

export const maxDuration = 60;

function requireConfiguration() {
  const { apiKey, from } = getResendConfig();
  requireCondition(
    apiKey && from,
    "Configure the Resend API key and verified sender.",
    503,
  );
}

// Vercel Cron calls GET. This endpoint never runs refunds or other maintenance.
export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    requireCondition(
      secret &&
        hashToken(req.headers.get("authorization") ?? "") ===
          hashToken("Bearer " + secret),
      "Not permitted",
      403,
    );
    requireConfiguration();
    await connectDB();
    return ok({ accepted: await deliverNotifications(4) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await requireUser("operations");
    requireCondition(
      ["admin", "superadmin"].includes(user.role),
      "Not permitted",
      403,
    );
    const { id } = z.object({ id: objectId }).parse(await req.json());
    requireConfiguration();
    await connectDB();
    const item = await Notification.findOneAndUpdate(
      {
        _id: id,
        status: { $in: ["pending", "failed"] },
        deliveryDeadline: { $gt: new Date() },
        attempts: { $lt: 6 },
        email: { $exists: true, $ne: "" },
      },
      { $set: { nextAttemptAt: new Date() } },
    ).select("key");
    requireCondition(
      item?.key,
      "This email is no longer eligible for retry.",
      409,
    );
    return ok({ accepted: await deliverNotifications(1, item.key) });
  } catch (error) {
    return errorResponse(error);
  }
}
