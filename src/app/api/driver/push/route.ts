import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireUser, requireCondition } from "@/lib/operations/security";
import { DriverPush } from "@/lib/operations/driver-push";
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
    const { endpoint, keys } = z
      .object({
        endpoint: z.string().url().max(2048),
        keys: z
          .object({
            auth: z.string().min(16).max(128),
            p256dh: z.string().min(64).max(256),
          })
          .optional(),
      })
      .parse(await req.json());
    const url = new URL(endpoint);
    requireCondition(
      url.protocol === "https:" &&
        !url.port &&
        !url.username &&
        !url.password &&
        /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
          url.hostname,
        ),
      "Unsupported push provider",
    );
    await connectDB();
    if (keys)
      await DriverPush.updateOne(
        { endpoint },
        { $set: { keys, driverId: user.id } },
        { upsert: true },
      );
    else await DriverPush.deleteOne({ driverId: user.id, endpoint });
    return ok({ updated: true });
  } catch (e) {
    return errorResponse(e);
  }
}
