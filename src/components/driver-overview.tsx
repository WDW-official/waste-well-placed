"use client";
import { useState, useEffect } from "react";
import { api, localDate } from "@/lib/operations/client";
import { gbp } from "@/lib/utils";
import { ValidatedTextarea } from "./validated-field";
import { toast } from "sonner";
import type { Workspace } from "./driver-workspace";

export function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.ceil((Date.parse(until) - now) / 1000);
  return (
    <strong>
      {seconds <= 0
        ? "Expired"
        : Math.floor(seconds / 60) +
          "m " +
          String(seconds % 60).padStart(2, "0") +
          "s left"}
    </strong>
  );
}
export function DriverPushToggle({ publicKey }: { publicKey: string }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator && "PushManager" in window)
      void navigator.serviceWorker.ready
        .then((r) => r.pushManager.getSubscription())
        .then((s) => setEnabled(!!s))
        .catch(() => setEnabled(false));
  }, []);
  if (!("PushManager" in window) || !("serviceWorker" in navigator))
    return <p>Push notifications are unavailable on this browser.</p>;
  return (
    <button
      className="btn btn-outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const reg = await navigator.serviceWorker.ready;
          const current = await reg.pushManager.getSubscription();
          if (current && enabled) {
            await api("/api/driver/push", { endpoint: current.endpoint });
            await current.unsubscribe();
            setEnabled(false);
          } else {
            const sub =
              current ??
              (await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: publicKey,
              }));
            await api("/api/driver/push", sub.toJSON());
            setEnabled(true);
          }
        } catch {
          toast.error(
            "Could not update offer alerts. Check notification permissions.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {enabled ? "Disable offer alerts" : "Enable offer alerts"}
    </button>
  );
}
export function londonDay(date: string | number) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(date));
}
type Pay = Workspace["payouts"][number];
const total = (row: Pay) =>
  row.offeredMinor + row.adjustments.reduce((a, v) => a + v.amountMinor, 0);
export function Earnings({
  data,
  refresh,
}: {
  data: Workspace;
  refresh: () => Promise<void>;
}) {
  const today = londonDay(Date.now());
  const week = new Date(today + "T00:00:00Z");
  week.setUTCDate(week.getUTCDate() - ((week.getUTCDay() + 6) % 7));
  const sum = (filter: (row: Pay) => boolean) =>
    gbp(data.payouts.filter(filter).reduce((v, row) => v + total(row), 0));
  const paidSince = (from: string) =>
    sum(
      (r) => r.status === "paid" && !!r.paidAt && londonDay(r.paidAt) >= from,
    );
  function download() {
    const lines = [
      [
        "Collection",
        "Date",
        "Status",
        "Offer GBP",
        "Adjustments GBP",
        "Total GBP",
        "Payment date",
      ],
      ...data.payouts.map((row) => [
        row.reference ?? "",
        row.collectionAt ? londonDay(row.collectionAt) : "",
        row.status,
        (row.offeredMinor / 100).toFixed(2),
        ((total(row) - row.offeredMinor) / 100).toFixed(2),
        (total(row) / 100).toFixed(2),
        row.paidAt ? londonDay(row.paidAt) : "",
      ]),
    ];
    const csv = lines
      .map((row) =>
        row
          .map(
            (v) => '"' + v.replace(/^[=+@]/, "'$&").replaceAll('"', '""') + '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "driver-earnings-" + today + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <section className="driver-hero">
        <h2>Payments received</h2>
        <div className="driver-numbers">
          {[
            ["Today", paidSince(today)],
            ["This week", paidSince(week.toISOString().slice(0, 10))],
            ["This month", paidSince(today.slice(0, 7) + "-01")],
          ].map(([label, value]) => (
            <div key={label}>
              {label}
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>
      <section className="platform-card">
        <h2>Earnings by job</h2>
        <p>
          Pending {sum((r) => r.status === "conditional")} · Approved or
          scheduled {sum((r) => ["approved", "scheduled"].includes(r.status))} ·
          Held {sum((r) => r.status === "held")}
        </p>
        <p className="muted">
          Totals cover your latest 100 offer records. Transfers are settled
          manually after approval.
        </p>
        {data.payouts.length ? (
          <button className="btn btn-outline my-3" onClick={download}>
            Download statement (CSV)
          </button>
        ) : (
          <p>No earnings yet.</p>
        )}
        {data.payouts.map((row) => (
          <details key={row._id} className="driver-detail">
            <summary>
              {row.reference} · {gbp(total(row))} ·{" "}
              {row.status === "conditional" ? "Pending review" : row.status}
            </summary>
            <p>
              Offer {gbp(row.offeredMinor)} · Collection{" "}
              {localDate(row.collectionAt)}
            </p>
            {row.adjustments.map((a, i) => (
              <p key={i}>
                {a.reason} · {gbp(a.amountMinor)}
              </p>
            ))}
            {row.status === "held" && <p>{row.holdReason}</p>}
            <p>
              Payment date · {localDate(row.paidAt ?? row.scheduledAt)}{" "}
              {row.transferReference}
            </p>
            <form
              className="platform-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                try {
                  await api("/api/driver/disputes", {
                    id: row._id,
                    note: new FormData(form).get("note"),
                  });
                  form.reset();
                  toast.success("Payment query sent. Follow it in Alerts.");
                  await refresh();
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            >
              <label>
                Question or dispute
                <ValidatedTextarea
                  name="note"
                  className="input"
                  required
                  minLength={5}
                  maxLength={2000}
                />
              </label>
              <button className="btn btn-outline">Send to operations</button>
            </form>
          </details>
        ))}
      </section>
    </>
  );
}
