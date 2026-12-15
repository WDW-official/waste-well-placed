import { DriverApplication, Assignment } from "./models";
import { notify, notifyStaff } from "./events";
import { expireOffers } from "./dispatch";

const expiryFields = [
  "licenceExpiresAt",
  "insuranceExpiresAt",
  "carrierExpiresAt",
  "motExpiresAt",
] as const;
export async function maintainDrivers() {
  const expiredOffers = await expireOffers();
  await DriverApplication.updateMany(
    { online: true, availableUntilAt: { $lte: new Date() } },
    { $set: { online: false } },
  );
  const threshold = new Date(Date.now() + 30 * 86400000);
  const drivers = DriverApplication.find({
    status: "active",
    $or: expiryFields.map((field) => ({ [field]: { $lte: threshold } })),
  })
    .select("userId version " + expiryFields.join(" "))
    .lean()
    .cursor();
  for await (const driver of drivers) {
    let expired = false;
    for (const field of expiryFields) {
      const expiry = driver[field];
      if (!expiry || expiry > threshold) continue;
      expired ||= expiry.getTime() <= Date.now();
      const date = expiry.toISOString().slice(0, 10);
      await notify({
        key: "expiry:" + driver._id + ":" + field + ":" + date,
        event: "document_expiry",
        reference: String(driver._id),
        recipientId: String(driver.userId),
        subject: "Driver document needs review",
        message:
          "Your " +
          field.replace("ExpiresAt", "") +
          " document is due for renewal on " +
          date +
          ". Open Application and renewals or contact operations if you have a live job.",
        href: "/driver/apply",
      });
    }
    if (!expired) continue;
    const live = await Assignment.findOne({
      driverId: driver.userId,
      live: true,
    }).lean();
    if (live)
      await notifyStaff(
        "document-pause:" + live._id + ":" + driver.version,
        "dispatch_attention",
        String(live.bookingId),
        "A document expired during a live assignment. Contact the driver and arrange a review.",
        "/admin/jobs/" + live.bookingId,
      );
    await DriverApplication.updateOne(
      { _id: driver._id, status: "active", version: driver.version },
      { $set: { status: "expired", online: false }, $inc: { version: 1 } },
    );
  }
  return expiredOffers;
}
