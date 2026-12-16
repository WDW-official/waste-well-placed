import Link from "next/link";
import { Layers, Clock3, CircleCheck, CirclePause } from "lucide-react";
import { TableSummary } from "@/components/admin-table-summary";
import { AdminPagination } from "@/components/admin-pagination";
import { AdminStatus } from "@/components/admin-status";
import { PaymentTrend } from "@/components/payment-charts";
import {
  activityReport,
  activityFields,
  activityValues,
  reports,
  type Activity,
} from "@/lib/admin-reports";
import type { ReportPeriod } from "@/lib/payment-report";
import { formatDate, gbp } from "@/lib/utils";

const summaries = {
  jobs: ["Pending payment", "Finished", "Cancelled"],
  quotes: ["Awaiting customer", "Accepted", "Rejected"],
  drivers: ["In review", "Active", "Suspended"],
  assignments: ["Offered", "Approved", "Rejected"],
};
const groups = {
  jobs: [
    ["pending_payment"],
    ["verified", "completed", "closed"],
    ["cancelled"],
  ],
  quotes: [["awaiting_customer"], ["accepted"], ["rejected"]],
  drivers: [
    ["submitted", "driving_review", "vehicle_review", "compliance_review"],
    ["active"],
    ["suspended"],
  ],
  assignments: [["offered"], ["approved"], ["rejected"]],
};
const captions = {
  jobs: "Jobs by creation date. Finished includes verified, completed and closed jobs.",
  quotes:
    "Quotes by creation date. Values include priced quotes even if they have not been accepted.",
  drivers:
    "Applications by submission date. Drafts are excluded. Older applications without a submission date use their creation date.",
  assignments:
    "Driver offers by offer date. Each offer counts separately, including repeat offers for the same job.",
};
export async function ActivityReport({
  name,
  period,
  q,
  page,
  offset,
}: {
  name: Activity;
  period: ReportPeriod;
  q: string;
  page: number;
  offset: number;
}) {
  const result = await activityReport(name, period, q, offset);
  const title = name === "drivers" ? "Applications" : reports[name].title;
  const totals = groups[name].map((keys) =>
    result.statuses.reduce(
      (sum, s) => sum + (keys.includes(s._id) ? s.count : 0),
      0,
    ),
  );
  const fields = activityFields[name];
  return (
    <>
      <TableSummary
        label={title + " summary"}
        items={[
          [title, result.count, Layers],
          [summaries[name][0], totals[0], Clock3],
          [summaries[name][1], totals[1], CircleCheck],
          [summaries[name][2], totals[2], CirclePause],
        ]}
      />
      <div className="report-notes">
        <p>{captions[name]} Dates use UK time. Statuses are current.</p>
      </div>
      {result.count > 0 ? (
        <div className="report-charts">
          <PaymentTrend
            key={JSON.stringify([name, period, q])}
            activity={title}
            unit={result.unit}
            points={result.points}
          />
          <section className="platform-card report-distribution">
            <h2>{title} by status</h2>
            {result.statuses.map((item) => (
              <div key={item._id} className="report-status">
                <span>{item._id?.replaceAll("_", " ") || "Unknown"}</span>
                <div aria-hidden="true">
                  <i
                    style={{ width: (item.count / result.count) * 100 + "%" }}
                  />
                </div>
                <strong>
                  {item.count} · {Math.round((item.count / result.count) * 100)}
                  %
                </strong>
              </div>
            ))}
          </section>
        </div>
      ) : (
        <p className="platform-notice">No records match these filters.</p>
      )}
      {result.count > 0 && (
        <section className="min-w-0">
          <h2 className="platform-section-title">{title}</h2>
          <div
            className="table-wrap"
            tabIndex={0}
            role="region"
            aria-label={title + " details"}
          >
            <table className="data-table">
              <thead>
                <tr>
                  {fields.map((field) => (
                    <th scope="col" key={field}>
                      {field}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => {
                  const [ref, day, status, ...extra] = activityValues(
                    name,
                    row,
                  );
                  const path =
                    name === "assignments"
                      ? "jobs/" + row.bookingId
                      : name + "/" + row._id;
                  return (
                    <tr key={String(row._id)}>
                      <th scope="row">
                        <Link href={"/admin/" + path} className="underline">
                          {ref || String(row._id)}
                        </Link>
                      </th>
                      <td>{formatDate(day!)}</td>
                      <td>
                        <AdminStatus status={status!} />
                      </td>
                      {extra.map((value, i) => {
                        const field = fields[i + 3];
                        return (
                          <td key={field}>
                            {!value ? (
                              "—"
                            ) : field === "Payment" ? (
                              <AdminStatus status={value} />
                            ) : field.endsWith("(GBP)") ? (
                              gbp(row.amount!)
                            ) : /^\d{4}-\d{2}-\d{2}$/.test(value) ? (
                              formatDate(value)
                            ) : (
                              value
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <AdminPagination
            count={result.count}
            page={page}
            q={q}
            filters={{ report: name, ...period }}
          />
        </section>
      )}
    </>
  );
}
