import { OperationsLayout } from "@/components/operations-layout";
import { OperationsDashboard } from "@/components/operations-dashboard";
import { RetryEmail } from "@/components/retry-email";
import { getSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { getResendConfig } from "@/lib/notifications";
import { Notification } from "@/lib/operations/models";
import { localDate } from "@/lib/operations/client";

async function EmailQueue() {
  await connectDB();
  const { apiKey, from } = getResendConfig();
  const rows = await Notification.find({ email: { $exists: true, $ne: "" } })
    .select(
      "event status attempts createdAt sentAt nextAttemptAt deliveryDeadline email",
    )
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return (
    <section className="mb-8 min-w-0">
      <h2 className="text-xl font-bold">Outgoing email</h2>
      <p className="text-sm my-3">
        The latest 100 queued emails are shown below. Accepted means Resend
        received the email. Messages queued before automatic delivery was
        enabled are on hold.
      </p>
      {(!apiKey || !from) && (
        <p role="alert">Email paused. Check the Resend API key and sender.</p>
      )}
      {!process.env.CRON_SECRET && (
        <p role="alert">Scheduled retries need a cron secret.</p>
      )}
      <div className="table-wrap">
        <table className="data-table" aria-label="Outgoing email">
          <thead>
            <tr>
              {[
                "Created",
                "Notification",
                "Recipient",
                "Status",
                "Attempts",
                "Eligible for retry",
                "Action",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const status =
                row.status === "sent"
                  ? "Accepted"
                  : !row.deliveryDeadline
                    ? "On hold"
                    : row.deliveryDeadline.getTime() <= Date.now()
                      ? "Expired"
                      : row.status === "sending"
                        ? "Sending"
                        : row.attempts >= 6
                          ? "Retry limit reached"
                          : row.status === "failed"
                            ? "Failed"
                            : "Pending";
              const retry = status === "Failed" || status === "Pending";
              return (
                <tr key={String(row._id)}>
                  <td>{localDate(row.createdAt.toISOString())}</td>
                  <td>{row.event?.replaceAll("_", " ")}</td>
                  <td>{row.email?.replace(/^(.).*@/, "$1•••@")}</td>
                  <td>{status}</td>
                  <td>{row.attempts}</td>
                  <td>
                    {retry && row.nextAttemptAt
                      ? localDate(row.nextAttemptAt.toISOString())
                      : "—"}
                  </td>
                  <td>
                    {retry && apiKey && from ? (
                      <RetryEmail id={String(row._id)} />
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>No outgoing emails yet.</p>}
    </section>
  );
}

export default async function Page() {
  const user = await getSession();
  return (
    <OperationsLayout title="Notifications">
      {user && ["admin", "superadmin"].includes(user.role) && <EmailQueue />}
      <h2 className="text-xl font-bold mb-3">Your notifications</h2>
      <OperationsDashboard view="notifications" />
    </OperationsLayout>
  );
}
