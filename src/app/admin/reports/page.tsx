import Link from "next/link";
import { ReportFilters, ReportTabs } from "./report-controls";
import {
  BriefcaseBusiness,
  FileText,
  Users,
  Truck,
  Download,
  Wallet,
  Undo2,
  ShieldAlert,
  Coins,
} from "lucide-react";
import { AdminPage } from "@/components/admin-page";
import { AdminStatus } from "@/components/admin-status";
import { TableSummary } from "@/components/admin-table-summary";
import { AdminPagination } from "@/components/admin-pagination";
import { PaymentTrend } from "@/components/payment-charts";
import { requireUser } from "@/lib/operations/security";
import { connectDB } from "@/lib/db";
import { gbp, formatDate } from "@/lib/utils";
import { londonDate } from "@/lib/collection-slots";
import { tableParams, type AdminTableParams } from "@/lib/admin-pagination";
import { availableReports, reports, validPeriod } from "@/lib/admin-reports";
import { ActivityReport } from "./activity";
import { notFound } from "next/navigation";
import { paymentReport, shiftDay } from "@/lib/payment-report";
import "./reports.css";

type Params = AdminTableParams & {
  from?: string;
  to?: string;
  report?: string;
};
const icons = {
  payments: Wallet,
  jobs: BriefcaseBusiness,
  quotes: FileText,
  drivers: Users,
  assignments: Truck,
};
const colours = ["#00775d", "#4974d2", "#a26adb", "#dc8022"];
const services: Record<string, string> = {
  load: "Load bookings",
  items: "Item bookings",
  photo: "Photo quotes",
};
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const allowed = availableReports(user.role);
  const name = params.report
    ? allowed.find((key) => key === params.report)
    : allowed[0];
  if (!name) notFound();
  const { q, page, offset } = tableParams(params);
  const today = londonDate();
  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const invalid = !validPeriod({ from, to });
  const filters = { report: name, from, to, q };
  const periods = [
    ["All time", ""],
    ["Last 7 days", shiftDay(today, -6)],
    ["Last 30 days", shiftDay(today, -29)],
    ["This month", today.slice(0, 7) + "-01"],
  ];
  const periodLabel = periods.find(
    ([, start]) => start === from && (!to || to === today),
  )?.[0];
  const range = invalid
    ? "Check dates"
    : periodLabel ||
      (from && to
        ? formatDate(from) + " – " + formatDate(to)
        : from
          ? "From " + formatDate(from)
          : "To " + formatDate(to));
  const download = !invalid && (
    <a
      className="report-download"
      download
      href={"/api/admin/reports?" + new URLSearchParams(filters)}
    >
      <Download size={16} aria-hidden="true" />
      Download CSV
    </a>
  );
  const controls = (
    <>
      <div className="report-toolbar">
        <ReportTabs active={name}>
          {allowed.map((key) => {
            const Icon = icons[key];
            return (
              <Link
                scroll={false}
                key={key}
                aria-current={key === name ? "page" : undefined}
                href={"?" + new URLSearchParams({ report: key, from, to })}
              >
                <Icon size={16} aria-hidden="true" />
                {reports[key].title}
              </Link>
            );
          })}
        </ReportTabs>
      </div>
      <ReportFilters
        key={JSON.stringify(filters)}
        invalid={invalid}
        summary={q ? range + " · " + q : range}
      >
        <nav aria-label="Reporting period">
          {periods.map(([label, start]) => (
            <Link
              key={label}
              aria-current={
                from === start && (!to || to === today) ? "page" : undefined
              }
              href={"?" + new URLSearchParams({ report: name, from: start, q })}
            >
              {label}
            </Link>
          ))}
        </nav>
        <form method="get">
          <input type="hidden" name="report" value={name} />
          <label>
            From
            <input
              className="input"
              type="date"
              name="from"
              max={today}
              defaultValue={from}
            />
          </label>
          <label>
            To
            <input
              className="input"
              type="date"
              name="to"
              max={today}
              defaultValue={to}
            />
          </label>
          <label>
            {reports[name].search}
            <input
              className="input"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={100}
              placeholder={"Search " + reports[name].title.toLowerCase()}
            />
          </label>
          <button className="btn btn-primary">Apply filters</button>
          {(from || to || q) && (
            <Link className="underline" href={"?report=" + name}>
              Reset
            </Link>
          )}
        </form>
      </ReportFilters>
    </>
  );
  if (invalid)
    return (
      <AdminPage title="Reports" action={download}>
        <div className="platform-stack payment-report">{controls}</div>
        <p role="alert" className="field-error">
          Choose valid dates up to today with the start on or before the end.
        </p>
      </AdminPage>
    );
  await connectDB();
  if (name !== "payments")
    return (
      <AdminPage title="Reports" action={download}>
        <div className="platform-stack payment-report">
          {controls}
          <ActivityReport
            name={name}
            period={{ from, to }}
            q={q}
            page={page}
            offset={offset}
          />
        </div>
      </AdminPage>
    );
  const report = await paymentReport(
    { from: from || undefined, to: to || undefined },
    q,
    offset,
  );
  let start = 0;
  const slices = report.services.map((item, i) => {
    const end = start + (item.paid / report.paid) * 100;
    const slice = colours[i % colours.length] + " " + start + "% " + end + "%";
    start = end;
    return slice;
  });
  return (
    <AdminPage title="Reports" action={download}>
      <div className="platform-stack payment-report">
        {controls}
        <TableSummary
          label="Booking report summary"
          items={[
            ["Amount paid", gbp(report.paid), Wallet],
            ["Refunds", gbp(report.refunds), Undo2],
            ["After refunds", gbp(report.paid - report.refunds), Coins],
            ["Disputed amount", gbp(report.disputed), ShieldAlert],
          ]}
        />
        <div className="report-notes">
          <strong>
            {report.count} {report.count === 1 ? "booking" : "bookings"} ·{" "}
            {gbp(report.count ? Math.round(report.paid / report.count) : 0)}{" "}
            average paid
          </strong>
          <p>
            Dates use UK time. Refunds and disputes are shown against the
            original payment. Disputes and processing fees are excluded from the
            refund calculation.
          </p>
          {report.estimated > 0 && (
            <p>
              * {report.estimated}{" "}
              {report.estimated === 1 ? "booking uses" : "bookings use"} the
              booking date or total where payment details are missing.
            </p>
          )}
        </div>
        {report.count > 0 ? (
          <>
            <div className="report-charts">
              <PaymentTrend
                key={JSON.stringify([from, to, q])}
                points={report.points}
                unit={report.unit}
              />
              <section className="platform-card">
                <h2>Paid by booking type</h2>
                <div
                  className="report-ring"
                  aria-hidden="true"
                  style={{
                    background: "conic-gradient(" + slices.join(",") + ")",
                  }}
                >
                  <strong>
                    {report.count}
                    <small>{report.count === 1 ? "booking" : "bookings"}</small>
                  </strong>
                </div>
                {report.services.map((item, i) => (
                  <div className="report-legend" key={item._id ?? "other"}>
                    <i style={{ background: colours[i % colours.length] }} />
                    <span>
                      {services[item._id] ?? "Other"} ({item.count})
                    </span>
                    <strong>{gbp(item.paid)}</strong>
                  </div>
                ))}
              </section>
            </div>
            <section className="platform-card">
              <h2>Paid by job status</h2>
              {report.statuses.map((item) => (
                <div key={item._id} className="report-status">
                  <span>
                    {item._id?.replaceAll("_", " ") ?? "Unknown"} ({item.count})
                  </span>
                  <div aria-hidden="true">
                    <i
                      style={{ width: (item.paid / report.paid) * 100 + "%" }}
                    />
                  </div>
                  <strong>{gbp(item.paid)}</strong>
                </div>
              ))}
            </section>
          </>
        ) : (
          <p className="platform-notice">No payments match these filters.</p>
        )}
        {report.count > 0 && (
          <section className="min-w-0">
            <h2 className="platform-section-title">Payment details</h2>
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Payment details"
            >
              <table className="data-table">
                <thead>
                  <tr>
                    {[
                      "Booking",
                      "Payment date",
                      "Job status",
                      "Payment",
                      "Amount paid",
                      "Refunds",
                      "After refunds",
                      "Disputed",
                    ].map((label) => (
                      <th scope="col" key={label}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={String(row._id)}>
                      <th scope="row">
                        <Link
                          className="underline"
                          href={
                            "/admin/jobs/" + String(row._id) + "?tab=payments"
                          }
                        >
                          {row.reference ?? String(row._id)}
                        </Link>
                        {row.estimated ? " *" : ""}
                      </th>
                      <td>{formatDate(row.day)}</td>
                      <td>
                        <AdminStatus status={row.status} />
                      </td>
                      <td>
                        <AdminStatus status={row.paymentStatus} />
                      </td>
                      <td>{gbp(row.paid)}</td>
                      <td>{gbp(row.refunds)}</td>
                      <td>{gbp(row.paid - row.refunds)}</td>
                      <td>{gbp(row.disputed)}</td>
                    </tr>
                  ))}
                  {!report.rows.length && (
                    <tr>
                      <td colSpan={8}>No payments on this page.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <AdminPagination
              page={page}
              count={report.count}
              q={q}
              filters={{ report: name, from, to }}
            />
          </section>
        )}
      </div>
    </AdminPage>
  );
}
