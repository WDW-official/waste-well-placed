import * as webpush from "web-push";
import { Schema, model, models, type Model } from "mongoose";
type Subscription = webpush.PushSubscription & { driverId: string };
export const DriverPush =
  (models.DriverPush as Model<Subscription> | undefined) ??
  model<Subscription>(
    "DriverPush",
    new Schema<Subscription>({
      driverId: { type: String, index: true },
      endpoint: { type: String, unique: true },
      keys: { auth: String, p256dh: String },
    }),
  );
export async function sendOfferPush(driverId: string, ttl: number) {
  const publicKey = process.env.DRIVER_PUSH_PUBLIC_KEY,
    privateKey = process.env.DRIVER_PUSH_PRIVATE_KEY;
  if (!publicKey || !privateKey || ttl <= 0) return;
  const subs = await DriverPush.find({ driverId }).lean();
  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          "Collection offer",
          {
            TTL: ttl,
            timeout: 5000,
            urgency: "high",
            vapidDetails: {
              subject: "https://wastewellplaced.co.uk",
              publicKey,
              privateKey,
            },
          },
        );
      } catch (e) {
        if (
          e instanceof webpush.WebPushError &&
          [404, 410].includes(e.statusCode)
        )
          await DriverPush.deleteOne({ _id: sub._id });
        else console.warn("Driver push delivery unavailable");
      }
    }),
  );
}
