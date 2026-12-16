"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PaymentPoint, PaymentSnapshot } from "@/lib/payment-report";
import { gbp } from "@/lib/utils";
function label(day: string) {
  if (day.length === 4) return day;
  const monthly = day.length === 7;
  return new Date(
    day + (monthly ? "-01" : "") + "T12:00:00Z",
  ).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    month: "short",
    ...(monthly ? { year: "numeric" } : { day: "numeric", year: "numeric" }),
  });
}
export function PaymentOverview({ data }: { data: PaymentSnapshot }) {
  const max = Math.max(1, ...data.recent.map((p) => p.paid));
  return (
    <Link href="/admin/reports" className="payment-overview">
      <div>
        <span>Amount paid · All time</span>
        <strong>{gbp(data.paid)}</strong>
        <small>
          {data.count} {data.count === 1 ? "booking" : "bookings"} · Before
          refunds{data.estimated > 0 ? " · Includes estimates" : ""}
        </small>
      </div>
      <div className="payment-week">
        <span>Last 7 days</span>
        <b>{gbp(data.recent.reduce((sum, p) => sum + p.paid, 0))}</b>
        <div aria-hidden="true">
          {data.recent.map((p) => (
            <i
              key={p.day}
              style={{ height: Math.max(4, (p.paid / max) * 100) + "%" }}
            />
          ))}
        </div>
      </div>
      <span className="payment-open">
        View reports <ArrowUpRight size={16} aria-hidden="true" />
      </span>
    </Link>
  );
}
export function PaymentTrend({
  points,
  unit,
  activity,
}: {
  points: PaymentPoint[];
  unit: string;
  activity?: string;
}) {
  const [selected, setSelected] = useState<number>();
  const value = (p: PaymentPoint) => (activity ? p.count : p.paid);
  const display = (p: PaymentPoint) =>
    activity ? String(p.count) : gbp(p.paid);
  const peak = Math.max(1, ...points.map(value));
  const scale = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    notation: "compact",
    maximumFractionDigits: 2,
  });
  const index =
    selected ??
    points.reduce(
      (best, p, i) => (value(p) > value(points[best]) ? i : best),
      0,
    );
  const point = points[index];
  if (!point) return null;
  const desc = (p: PaymentPoint) =>
    (unit === "week" ? "Week of " : "") + label(p.day);
  return (
    <section className="platform-card payment-trend">
      <h2>
        {activity || "Amount paid"} by {unit}
      </h2>
      <p aria-live="polite">
        {desc(point)} · <strong>{display(point)}</strong>
        {!activity && (
          <>
            {" "}
            · {point.count} {point.count === 1 ? "booking" : "bookings"}
          </>
        )}
      </p>
      <div className="payment-graph">
        <div className="payment-scale" aria-hidden="true">
          <span>{activity ? peak : scale.format(peak / 100)}</span>
          {peak > 1 && (!activity || peak % 2 === 0) && (
            <span>{activity ? peak / 2 : scale.format(peak / 200)}</span>
          )}
          <span>{activity ? "0" : "£0"}</span>
        </div>
        <div
          className="payment-plot"
          role="group"
          aria-label="Select a period to see its total"
        >
          {points.map((p, i) => (
            <button
              key={p.day}
              type="button"
              aria-label={desc(p) + ", " + display(p)}
              aria-pressed={i === index}
              onClick={() => setSelected(i)}
              onFocus={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)}
            >
              <span
                style={{
                  height: value(p)
                    ? "max(2px, " + (value(p) / peak) * 100 + "%)"
                    : "0",
                }}
              />
            </button>
          ))}
        </div>
        <div className="payment-axis">
          <span>{label(points[0].day)}</span>
          {points.length > 1 && (
            <span>{label(points[points.length - 1].day)}</span>
          )}
        </div>
      </div>
    </section>
  );
}
