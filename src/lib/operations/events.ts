import { createHash } from "node:crypto";
import { after } from "next/server";
import type { ClientSession } from "mongoose";
import { Audit, User } from "@/lib/models";
import { Notification } from "./models";
import { rolesWithPermission, type Permission } from "./policy";
import {
  sendEmail,
  emailSafe,
  getResendConfig,
  emailOrigin,
} from "@/lib/notifications";

const staffSubjects: Record<string, string> = {
  driver_application: "New driver application",
  booking_created: "New collection job",
  quote_accepted: "Photo quote accepted",
  job_assigned: "Driver assigned to a collection",
  paid_unassigned: "Collection payment received",
  late_payment: "Late collection payment needs review",
  payment_refunded: "Collection payment refunded",
  payment_dispute_opened: "Collection payment disputed",
  payment_dispute_closed: "Collection payment dispute closed",
};

export async function audit(
  actorId: string,
  action: string,
  entityId: string,
  detail: Record<string, unknown> = {},
  session?: ClientSession,
) {
  await Audit.create(
    [{ actorId, action, entity: "operations", entityId, detail }],
    { session },
  );
}
export async function notify(
  input: {
    key: string;
    event: string;
    reference: string;
    subject: string;
    message: string;
    href: string;
    recipientId?: string;
    email?: string;
  },
  session?: ClientSession,
) {
  if (input.recipientId && !input.email) {
    const recipient = await User.findById(input.recipientId)
      .select("email")
      .session(session ?? null)
      .lean();
    input = { ...input, email: recipient?.email };
  }
  // Old records have no deadline and stay on hold. Never replay the existing backlog.
  const lifetime = input.href.startsWith("/reset-password?")
    ? 3600_000
    : 24 * 3600_000;
  const inserted = await Notification.updateOne(
    { key: input.key },
    {
      $setOnInsert: {
        ...input,
        deliveryDeadline: new Date(Date.now() + lifetime),
      },
    },
    { upsert: true, session },
  );
  if (
    !inserted.upsertedCount ||
    !input.email ||
    input.event === "customer_welcome"
  )
    return;
  // Schedule outside the MongoDB transaction. The worker can only claim committed rows.
  try {
    after(async () => {
      try {
        await deliverNotifications(1, input.key);
        await deliverNotifications(1);
      } catch {
        console.error(
          "Email worker interrupted. Queued messages will be retried.",
        );
      }
    });
  } catch {
    // Imports and CLI jobs can queue notifications without a Next.js request.
    if (process.env.NODE_ENV !== "test")
      console.warn("Email queued for scheduled delivery");
  }
}
export async function notifyStaff(
  key: string,
  event: string,
  reference: string,
  message: string,
  href: string,
  session?: ClientSession,
  permission: Permission = "operations",
) {
  const inbox = (
    process.env.NOTIFICATION_ADMIN_EMAIL ?? "wastewellplaced.app@gmail.com"
  ).trim();
  const recipients = await User.find({
    role: { $in: rolesWithPermission(permission) },
  })
    .select("email")
    .session(session ?? null)
    .lean();
  const inboxAccount = recipients.find(
    (recipient) => recipient.email.toLowerCase() === inbox.toLowerCase(),
  );
  const alert = {
    event,
    reference,
    subject: `Waste Well Placed: ${staffSubjects[event] ?? event.replaceAll("_", " ")}`,
    message,
    href,
  };

  if (inbox) {
    await notify(
      {
        ...alert,
        key: `${key}:admin-inbox`,
        email: inbox,
        recipientId: inboxAccount ? String(inboxAccount._id) : undefined,
      },
      session,
    );
  }
  for (const recipient of recipients) {
    if (recipient === inboxAccount) continue;
    await notify(
      {
        ...alert,
        key: `${key}:${recipient._id}`,
        recipientId: String(recipient._id),
        email: recipient.email,
      },
      session,
    );
  }
}
async function currentAccessLink(email: string, href: string) {
  const driver = href.startsWith("/driver/access?");
  if (!driver && !href.startsWith("/reset-password?")) return true;
  const token = new URLSearchParams(href.split("?")[1]).get("token");
  if (!token) return false;
  const hash = createHash("sha256").update(token).digest("hex");
  return !!(await User.exists({
    email,
    ...(driver
      ? {
          driverPasswordPending: true,
          driverAccessTokenHash: hash,
          driverAccessExpiresAt: { $gt: new Date() },
        }
      : { resetTokenHash: hash, resetTokenExpiresAt: { $gt: new Date() } }),
  }));
}

export async function deliverNotifications(limit = 30, key?: string) {
  const { apiKey, from } = getResendConfig();
  if (!apiKey || !from) {
    console.info("Queued email delivery paused until Resend is configured");
    return 0;
  }

  let delivered = 0;
  for (let index = 0; index < limit; index++) {
    const now = new Date();
    const item = await Notification.findOneAndUpdate(
      {
        ...(key ? { key } : {}),
        email: { $exists: true, $ne: "" },
        attempts: { $lt: 6 },
        deliveryDeadline: { $gt: now },
        $or: [
          {
            status: { $in: ["pending", "failed"] },
            nextAttemptAt: { $lte: now },
          },
          {
            status: "sending",
            lockedAt: { $lt: new Date(Date.now() - 300_000) },
          },
        ],
      },
      { $set: { status: "sending", lockedAt: now }, $inc: { attempts: 1 } },
      { new: true, sort: { createdAt: 1 } },
    );
    if (!item) break;

    let success = false;
    try {
      if (!(await currentAccessLink(item.email!, item.href ?? ""))) {
        await Notification.updateOne(
          { _id: item._id, status: "sending", lockedAt: now },
          { $set: { status: "failed", deliveryDeadline: now } },
        );
        continue;
      }
      const root = emailOrigin();
      const welcome = item.event === "customer_welcome";

      success = await sendEmail(
        item.email!,
        item.subject ?? "Waste Well Placed update",
        welcome
          ? `<h2 style="color:#005044">Welcome to Waste Well Placed</h2><p>${emailSafe(item.message ?? "")}</p><p><a href="${emailSafe(root + item.href)}">Set your password</a></p><p><a href="${emailSafe(root + "/account/bookings")}">View my bookings</a></p>`
          : `<p>${emailSafe(item.message ?? "")}</p>${item.href?.startsWith("/") ? `<p><a href="${emailSafe(root + item.href)}">View update</a></p>` : ""}`,
        String(item._id),
      );
    } catch {
      /* Persist the failed delivery for retry. */
    }
    await Notification.updateOne(
      { _id: item._id, status: "sending", lockedAt: now },
      {
        $set: {
          status: success ? "sent" : "failed",
          ...(success
            ? { sentAt: new Date() }
            : {
                nextAttemptAt: new Date(
                  Date.now() + Math.min(3600_000, 60_000 * 2 ** item.attempts),
                ),
              }),
        },
      },
    );
    if (success) delivered++;
  }
  return delivered;
}
