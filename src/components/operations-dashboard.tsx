"use client";
import { PaymentOverview } from "./payment-charts";
import type { PaymentSnapshot } from "@/lib/payment-report";
import { AdminTableSummary } from "./admin-table-summary";
import { RefreshCw } from "lucide-react";
import { AdminPage } from "./admin-page";
import { AdminStatus } from "./admin-status";
import { AdminPagination } from "./admin-pagination";
import { CheckPayment } from "./check-payment";
import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { Select } from "./select";
import { useSearchParams } from "next/navigation";
import { api, localDate } from "@/lib/operations/client";
import { gbp } from "@/lib/utils";
import {
  AdminSkeleton,
  TableRowsSkeleton,
  SkeletonBlock,
} from "./admin-skeleton";
const overviewMetrics = [
  {
    key: "quotes",
    label: "Photo quotes",
    href: "/admin/quotes",
  },
  {
    key: "unassigned",
    label: "Awaiting a driver",
    href: "/admin/jobs",
  },
  {
    key: "driverApplications",
    label: "Driver applications",
    href: "/admin/drivers",
  },
  {
    key: "evidence",
    label: "Evidence to review",
    href: "/admin/jobs?status=evidence_submitted",
  },
];
type Row = {
  _id: string;
  reference?: string;
  legalName?: string;
  basedIn?: string;
  postcode?: string;
  ownsVan?: boolean;
  name?: string;
  email?: string;
  phone?: string;
  message?: string;
  company?: string;
  status?: string;
  event?: string;
  subject?: string;
  attempts?: number;
  href?: string;
  paymentStatus?: string;
  refundsMinor?: number;
  chargebackMinor?: number;
  scheduledAt?: string;
  createdAt?: string;
  submittedAt?: string;
  expiresAt?: string;
  totalMinor?: number;
  offeredMinor?: number;
  contact?: { name?: string; email?: string; phone?: string };
  customer?: { name?: string; email?: string; phone?: string };
  address?: { postcode?: string };
  price?: { totalMinor?: number };
  photos?: { secureUrl: string }[];
  assignmentId?: string;
  bookingId?: string;
  note?: string;
  dueAt?: string;
  permitReference?: string;
  active?: boolean;
};
function statusLabel(value: string) {
  const payment = value.startsWith("payment:");
  const label = payment ? value.slice("payment:".length) : value;
  return (
    (payment ? "Payment · " : "") +
    label.charAt(0).toUpperCase() +
    label.slice(1).replaceAll("_", " ")
  );
}
function QueueTable({
  refresh,
  rows,
  quotes,
  canDispatch,
  loading,
  error,
}: {
  refresh: () => void;
  rows: Row[];
  quotes: boolean;
  canDispatch: boolean;
  loading: boolean;
  error: string;
}) {
  const headers = [
    "Reference",
    "Status",
    "Customer",
    quotes ? "Submitted" : "Collection",
    quotes ? "Photos" : "Payment",
    "Total",
    "Actions",
  ];
  return (
    <div
      className="table-wrap min-w-0"
      tabIndex={0}
      role="region"
      aria-label={quotes ? "Quote list" : "Job list"}
    >
      <table
        className="data-table queue-table"
        aria-busy={loading}
        aria-label={quotes ? "Photo quotations" : "Collection jobs"}
      >
        <thead>
          <tr>
            {headers.map((header) => (
              <th scope="col" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <TableRowsSkeleton columns={headers.length} />
          ) : !rows.length ? (
            <tr>
              <td colSpan={headers.length}>
                {error
                  ? "Unable to load records."
                  : "No records match this queue."}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const href = `/admin/${quotes ? "quotes" : "jobs"}/${row._id}`;
              const reference = row.reference ?? row._id.slice(-8);
              const customer = row.contact ?? row.customer;
              const total = quotes ? row.totalMinor : row.price?.totalMinor;
              const date = quotes ? row.createdAt : row.scheduledAt;
              const canAssign =
                !quotes &&
                canDispatch &&
                row.status === "confirmed" &&
                row.paymentStatus === "paid" &&
                !!row.scheduledAt &&
                !row.assignmentId &&
                !row.refundsMinor &&
                !row.chargebackMinor;
              const photos = !!row.photos?.length && (
                <div className="flex gap-1">
                  {row.photos.slice(0, 3).map((photo, index) => (
                    <a
                      key={photo.secureUrl}
                      href={photo.secureUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        loading="lazy"
                        className="size-7 rounded object-cover"
                        src={photo.secureUrl}
                        alt={`Photo ${index + 1} for ${reference}`}
                      />
                    </a>
                  ))}
                </div>
              );
              return (
                <tr key={row._id}>
                  <th scope="row">
                    <Link href={href}>{reference}</Link>
                    <small>{row.address?.postcode}</small>
                    {!quotes && row.createdAt && (
                      <small>Submitted {localDate(row.createdAt)}</small>
                    )}
                    {!quotes && photos}
                  </th>
                  <td>
                    <AdminStatus status={row.status} />
                  </td>
                  <td>
                    {customer?.name || "—"}
                    {customer?.email && (
                      <small>
                        <a href={`mailto:${customer.email}`}>
                          {customer.email}
                        </a>
                      </small>
                    )}
                    {customer?.phone && (
                      <small>
                        <a href={`tel:${customer.phone}`}>{customer.phone}</a>
                      </small>
                    )}
                  </td>
                  <td>
                    {date ? localDate(date) : quotes ? "—" : "Unscheduled"}
                  </td>
                  <td className="capitalize">
                    {quotes ? (
                      photos || "—"
                    ) : (
                      <AdminStatus status={row.paymentStatus} />
                    )}
                  </td>
                  <td>{total == null ? "—" : gbp(total)}</td>
                  <td>
                    <Link href={href} aria-label={`Open ${reference}`}>
                      Open →
                    </Link>
                    {canAssign && (
                      <Link className="block" href={`${href}?tab=dispatch`}>
                        Assign driver
                      </Link>
                    )}
                    {!quotes && row.paymentStatus === "pending" && (
                      <CheckPayment bookingId={row._id} onChecked={refresh} />
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export function OperationsDashboard({
  view = "jobs",
  showSummary = false,
}: {
  view?: string;
  showSummary?: boolean;
}) {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") ?? "";
  const [rows, setRows] = useState<Row[]>([]);
  const [payments, setPayments] = useState<PaymentSnapshot>();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [canDispatch, setCanDispatch] = useState(false);
  const [q, setQ] = useState("");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [status, setStatus] = useState(initialStatus);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const isQueue = view === "jobs" || view === "quotes";
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const filters = useRef({ q: "", status: initialStatus, page: "1" });
  const searchLabel = isQueue
    ? "Reference, name, email, phone or postcode"
    : view === "drivers"
      ? "Name, phone, town or postcode"
      : "Search " + view;
  const [breakdown, setBreakdown] = useState<Record<string, number> | null>(
    null,
  );
  const sequence = useRef(0);
  const summaryLoaded = useRef(false);
  const load = useCallback(
    async (background = false) => {
      const request = ++sequence.current;
      setRefreshing(background);
      if (!background) {
        setLoading(true);
        setError("");
      }
      try {
        const params = new URLSearchParams({
          view,
          summary:
            showSummary && (background || !summaryLoaded.current) ? "1" : "0",
          ...filters.current,
        });
        const data = await api<{
          rows: Row[];
          count: number;
          breakdown: Record<string, number>;
          statuses: string[];
          paymentStatuses: string[];
          selectedStatus: string;
          counts: Record<string, number>;
          payments?: PaymentSnapshot;
          canDispatch: boolean;
        }>(`/api/operations?${params}`);
        if (request !== sequence.current) return;
        setRows(data.rows);
        setCount(data.count);
        setBreakdown(data.breakdown);
        setStatuses([
          ...data.statuses,
          ...data.paymentStatuses.map((value) => "payment:" + value),
        ]);
        setStatus(data.selectedStatus);
        filters.current.status = data.selectedStatus;
        if (params.get("summary") === "1") {
          summaryLoaded.current = true;
          setCounts(data.counts);
          setPayments(data.payments);
        }
        setCanDispatch(data.canDispatch);
        setError("");
      } catch (failure) {
        if (request === sequence.current)
          setError(
            failure instanceof Error ? failure.message : "Unable to load",
          );
      } finally {
        if (request === sequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [view, showSummary],
  );
  function applyFilters(value: string, target = 1, search = filters.current.q) {
    setStatus(value);
    setPage(target);
    filters.current = { q: search, status: value, page: String(target) };
    setRows([]);
    void load();
  }
  useEffect(() => {
    setStatus(initialStatus);
    setPage(1);
    filters.current = { ...filters.current, status: initialStatus, page: "1" };
    void load();
  }, [load, initialStatus]);
  useEffect(() => {
    if (showSummary || !isQueue || loading) return;
    const refresh = () => {
      if (!document.hidden) void load(true);
    };
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isQueue, load, loading, showSummary]);
  const dashboard = (
    <div className="platform-stack">
      {!showSummary && breakdown && (
        <AdminTableSummary view={view} count={count} breakdown={breakdown} />
      )}
      {showSummary && (loading || !!Object.keys(counts).length) && (
        <nav
          className="admin-overview-metrics"
          aria-label="Collection operations summary"
        >
          {overviewMetrics.map(({ key, label, href }) =>
            loading && !summaryLoaded.current ? (
              <div key={key}>
                <SkeletonBlock className="skeleton-line-long" />
              </div>
            ) : (
              <Link className="admin-overview-metric" key={key} href={href}>
                <strong>{counts[key] ?? 0}</strong>
                <span>
                  {label}
                  {key === "quotes" && (
                    <small>
                      {gbp(counts.openQuoteTotalMinor ?? 0)} in open quotes
                    </small>
                  )}
                </span>
              </Link>
            ),
          )}
        </nav>
      )}
      {showSummary && payments && <PaymentOverview data={payments} />}
      <form
        className={
          isQueue || view === "drivers"
            ? "platform-filters queue-filters"
            : "platform-filters"
        }
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters(status, 1, q.trim());
        }}
      >
        <input
          className="input"
          type="search"
          maxLength={100}
          aria-label={searchLabel}
          placeholder={
            isQueue ? "Reference, customer or postcode" : searchLabel
          }
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        {view !== "policy" && (
          <Select
            aria-label="Filter by status"
            options={[
              { value: "", label: "All statuses" },
              ...statuses.map((value) => ({
                value,
                label: statusLabel(value),
              })),
            ]}
            value={status}
            selectedLabel={status ? statusLabel(status) : undefined}
            onValueChange={(value) => applyFilters(value)}
          />
        )}
        <button className="btn btn-primary">Search</button>
        {filters.current.q && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setQ("");
              applyFilters(status, 1, "");
            }}
          >
            Clear
          </button>
        )}
      </form>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {view === "drivers" ? (
        <div
          className="table-wrap"
          role="region"
          aria-label="Driver applications"
          tabIndex={0}
        >
          <table className="data-table driver-applications" aria-busy={loading}>
            <thead>
              <tr>
                {["Applicant", "Status", "Submitted", "Vehicle", "Action"].map(
                  (title) => (
                    <th key={title}>{title}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableRowsSkeleton columns={5} />
              ) : !rows.length ? (
                <tr>
                  <td colSpan={5}>No applications match.</td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row._id}>
                    <th scope="row">
                      <Link href={"/admin/drivers/" + row._id}>
                        {row.legalName || "Applicant"}
                      </Link>
                      <small>
                        {[row.basedIn, row.postcode, row.phone]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </th>
                    <td>
                      <AdminStatus status={row.status ?? "draft"} />
                    </td>
                    <td>
                      {row.submittedAt
                        ? localDate(row.submittedAt)
                        : row.status === "draft"
                          ? "Awaiting submission"
                          : "Date unavailable"}
                    </td>
                    <td>
                      {row.ownsVan == null
                        ? "—"
                        : row.ownsVan
                          ? "Own van"
                          : "Company vehicle"}
                    </td>
                    <td>
                      <Link
                        className="btn btn-outline"
                        href={"/admin/drivers/" + row._id}
                      >
                        {row.status === "draft" ? "View" : "Review"}
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : isQueue ? (
        <QueueTable
          refresh={() => void load(true)}
          rows={rows}
          quotes={view === "quotes"}
          canDispatch={canDispatch}
          loading={loading}
          error={error}
        />
      ) : (
        <>
          {loading && <AdminSkeleton variant="cards" />}
          {!loading && !rows.length && !error && (
            <div className="platform-card">No records match this queue.</div>
          )}
          <div className="platform-record-grid">
            {!loading &&
              rows.map((row) => {
                const href =
                  view === "drivers"
                    ? `/admin/drivers/${row._id}`
                    : row.bookingId
                      ? `/admin/jobs/${row.bookingId}`
                      : undefined;
                return (
                  <article className="platform-card" key={row._id}>
                    <div className="platform-card-heading">
                      <h2>
                        {href ? (
                          <Link href={href}>
                            {row.reference ??
                              row.legalName ??
                              row.name ??
                              row.subject ??
                              row._id.slice(-8)}
                          </Link>
                        ) : (
                          (row.name ??
                          row.subject ??
                          row.reference ??
                          row._id.slice(-8))
                        )}
                      </h2>
                      <AdminStatus
                        status={
                          row.status ?? (row.active ? "active" : "inactive")
                        }
                      />
                    </div>
                    {!!row.photos?.length && (
                      <div className="platform-photos">
                        {row.photos.slice(0, 3).map((photo) => (
                          <a
                            href={photo.secureUrl}
                            key={photo.secureUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.secureUrl} alt="Customer waste" />
                          </a>
                        ))}
                      </div>
                    )}
                    {row.customer && (
                      <p>
                        {row.customer.name} · {row.customer.email}
                        <br />
                        {row.customer.phone}
                      </p>
                    )}
                    {row.address?.postcode && <p>{row.address.postcode}</p>}
                    {row.scheduledAt && <p>{localDate(row.scheduledAt)}</p>}
                    {row.paymentStatus && (
                      <p>
                        Payment: {row.paymentStatus} ·{" "}
                        {gbp(row.price?.totalMinor ?? 0)}
                      </p>
                    )}
                    {row.totalMinor !== undefined && (
                      <p>Quote: {gbp(row.totalMinor)}</p>
                    )}
                    {row.offeredMinor !== undefined && (
                      <p>Original offer: {gbp(row.offeredMinor)}</p>
                    )}
                    {row.note && <p>{row.note}</p>}
                    {row.message && <p>{row.message}</p>}
                    {row.email && (
                      <a href={`mailto:${row.email}`}>{row.email}</a>
                    )}
                    {row.phone && (
                      <p>
                        <a href={`tel:${row.phone}`}>{row.phone}</a>
                      </p>
                    )}
                    {row.permitReference && (
                      <p>
                        Permit: {row.permitReference}
                        <br />
                        Recheck: {localDate(row.expiresAt)}
                      </p>
                    )}
                    {row.event && (
                      <p>
                        {row.event} · {row.attempts ?? 0} delivery attempts
                      </p>
                    )}
                    {href && (
                      <div className="platform-actions">
                        <Link className="btn btn-outline" href={href}>
                          Open record →
                        </Link>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        </>
      )}
      <AdminPagination
        count={count}
        page={page}
        loading={loading}
        onPageChange={(p) => applyFilters(status, p)}
      />
    </div>
  );
  if (!showSummary) return dashboard;
  return (
    <AdminPage
      title="Operations overview"
      action={
        <button
          type="button"
          className="overview-refresh"
          aria-label="Refresh overview"
          title="Refresh overview"
          aria-busy={refreshing}
          disabled={loading || refreshing}
          onClick={() => void load(true)}
        >
          <RefreshCw
            aria-hidden="true"
            size={19}
            className={refreshing ? "motion-safe:animate-spin" : undefined}
          />
        </button>
      }
    >
      {dashboard}
    </AdminPage>
  );
}
