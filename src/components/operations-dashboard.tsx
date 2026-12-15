"use client";
import { CheckPayment } from "./check-payment";
import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { quoteActions } from "@/lib/operations/quote-actions";
import { Select } from "./select";
import { useRouter, useSearchParams } from "next/navigation";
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
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ");
}
function QueueTable({
  onFilter,
  refresh,
  rows,
  quotes,
  canDispatch,
  loading,
  error,
}: {
  onFilter: (status: string) => void;
  refresh: () => void;
  rows: Row[];
  quotes: boolean;
  canDispatch: boolean;
  loading: boolean;
  error: string;
}) {
  const router = useRouter();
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
              const actions = quotes
                ? canDispatch &&
                  ["new", "reviewing", "awaiting_customer"].includes(
                    row.status ?? "",
                  )
                  ? quoteActions.map(({ value, label }) => ({
                      value: `${href}?action=${value}`,
                      label,
                    }))
                  : [{ value: href, label: "View quotation" }]
                : [
                    ...(canDispatch && (canAssign || row.assignmentId)
                      ? [
                          {
                            value: href + "?tab=dispatch",
                            label: canAssign
                              ? "Assign driver"
                              : "View dispatch",
                          },
                        ]
                      : []),
                    ...(row.status === "evidence_submitted"
                      ? [
                          {
                            value: href + "?tab=evidence",
                            label: "Review evidence",
                          },
                        ]
                      : []),
                    { value: href + "?tab=payments", label: "Review payment" },
                    {
                      value: href + "?tab=history",
                      label: "View status history",
                    },
                  ];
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
                    {row.status ? (
                      <Select
                        variant="plain"
                        className="queue-status"
                        aria-label={`Status options for ${reference}: ${statusLabel(row.status)}`}
                        selectedLabel={statusLabel(row.status)}
                        value=""
                        options={[
                          ...actions,
                          {
                            value: "filter",
                            label: `Show only ${statusLabel(row.status).toLowerCase()}`,
                          },
                        ]}
                        onValueChange={(value) =>
                          value === "filter"
                            ? onFilter(row.status!)
                            : router.push(value)
                        }
                      />
                    ) : (
                      "—"
                    )}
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
                    {quotes
                      ? photos || "—"
                      : (row.paymentStatus?.replaceAll("_", " ") ?? "—")}
                    {!quotes && row.paymentStatus === "pending" && (
                      <CheckPayment bookingId={row._id} onChecked={refresh} />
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
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [canDispatch, setCanDispatch] = useState(false);
  const [q, setQ] = useState("");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [status, setStatus] = useState(initialStatus);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const isQueue = view === "jobs" || view === "quotes";
  const filters = useRef({ q: "", status: initialStatus });
  const sequence = useRef(0);
  const load = useCallback(
    async (background = false) => {
      const request = ++sequence.current;
      if (!background) {
        setLoading(true);
        setError("");
      }
      try {
        const params = new URLSearchParams({ view, ...filters.current });
        const data = await api<{
          rows: Row[];
          statuses: string[];
          counts: Record<string, number>;
          canDispatch: boolean;
        }>(`/api/operations?${params}`);
        if (request !== sequence.current) return;
        setRows(data.rows);
        setStatuses(data.statuses);
        setCounts(data.counts);
        setCanDispatch(data.canDispatch);
        setError("");
      } catch (failure) {
        if (request === sequence.current)
          setError(
            failure instanceof Error ? failure.message : "Unable to load",
          );
      } finally {
        if (request === sequence.current) setLoading(false);
      }
    },
    [view],
  );
  function applyStatus(value: string) {
    setStatus(value);
    filters.current = { q, status: value };
    setRows([]);
    void load();
  }
  useEffect(() => {
    setStatus(initialStatus);
    filters.current.status = initialStatus;
    void load();
  }, [load, initialStatus]);
  useEffect(() => {
    if (!isQueue || loading) return;
    const refresh = () => {
      if (!document.hidden) void load(true);
    };
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isQueue, load, loading]);
  return (
    <div className="platform-stack">
      {showSummary && (loading || !!Object.keys(counts).length) && (
        <nav
          className="admin-overview-metrics"
          aria-label="Collection operations summary"
        >
          {overviewMetrics.map(({ key, label, href }) =>
            loading ? (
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
      <form
        className={
          isQueue || view === "drivers"
            ? "platform-filters queue-filters"
            : "platform-filters"
        }
        onSubmit={(event) => {
          event.preventDefault();
          applyStatus(status);
        }}
      >
        <input
          className="input"
          aria-label={
            view === "drivers"
              ? "Name, phone, town or postcode"
              : view === "quotes"
                ? "Search reference"
                : "Search reference, email or postcode"
          }
          placeholder={
            view === "drivers"
              ? "Name, phone, town or postcode"
              : view === "quotes"
                ? "Search reference"
                : "Search reference, email or postcode"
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
            onValueChange={applyStatus}
          />
        )}
        <button className="btn btn-primary">Search / refresh</button>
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
                    <td>{statusLabel(row.status ?? "draft")}</td>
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
          onFilter={applyStatus}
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
                      <span className="platform-badge">
                        {row.status ?? (row.active ? "approved" : "pending")}
                      </span>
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
      <p className="muted">
        Queues show the first 100 matching records. Search or filter to narrow
        the list.
      </p>
    </div>
  );
}
