import type { PipelineStage } from "mongoose";
import { Booking, Payment } from "./models";
import { londonDate } from "./collection-slots";
import { literalSearch } from "./admin-search";
import { adminPageSize } from "./admin-pagination";

export type ReportPeriod = { from?: string; to?: string };
export type PaymentPoint = { day: string; paid: number; count: number };
type Group = { _id: string; paid: number; count: number };
type Totals = {
  paid: number;
  refunds: number;
  disputed: number;
  count: number;
  estimated: number;
};
export type PaymentRow = {
  _id: unknown;
  reference: string;
  day: string;
  status: string;
  paymentStatus: string;
  paid: number;
  refunds: number;
  disputed: number;
  estimated: boolean;
};
type Result = {
  totals: Totals[];
  days: Group[];
  statuses: Group[];
  services: Group[];
  rows: PaymentRow[];
};
export type PaymentSnapshot = Totals & { recent: PaymentPoint[] };

export function shiftDay(day: string, change: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + change);
  return date.toISOString().slice(0, 10);
}
export function validDay(day: string) {
  if (day < "1900-01-01" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
  );
}

// One entry per booking. A checkout retry must not create a second receipt.
// Prefer the original confirmation event because a replay can update verifiedAt.
function paymentPipeline(
  { from, to }: ReportPeriod,
  q: string,
): PipelineStage[] {
  const match: Record<string, unknown> = {
    paymentStatus: { $in: ["paid", "refunded", "part_paid", "deposit_paid"] },
  };
  if (q)
    match.$or = [
      { reference: literalSearch(q) },
      { status: literalSearch(q.replaceAll(" ", "_")) },
    ];
  return [
    { $match: match },
    {
      $lookup: {
        from: Payment.collection.name,
        localField: "_id",
        foreignField: "bookingId",
        pipeline: [
          { $match: { status: "paid", verifiedAt: { $type: "date" } } },
          { $sort: { verifiedAt: 1, _id: 1 } },
          { $limit: 1 },
          { $project: { verifiedAt: 1, amountMinor: 1 } },
        ],
        as: "receipts",
      },
    },
    {
      $set: {
        receipt: { $first: "$receipts" },
        confirmation: {
          $first: {
            $filter: {
              input: "$events",
              as: "event",
              cond: {
                $or: [
                  { $eq: ["$$event.note", "Stripe payment verified"] },
                  { $eq: ["$$event.status", "payment_review"] },
                ],
              },
            },
          },
        },
      },
    },
    {
      $set: {
        received: {
          $ifNull: ["$confirmation.at", "$receipt.verifiedAt", null],
        },
        recorded: {
          $cond: [
            { $gt: ["$paidMinor", 0] },
            "$paidMinor",
            { $ifNull: ["$receipt.amountMinor", 0] },
          ],
        },
      },
    },
    {
      $project: {
        reference: 1,
        status: 1,
        paymentStatus: 1,
        kind: { $ifNull: ["$kind", "other"] },
        estimated: {
          $or: [{ $eq: ["$received", null] }, { $lte: ["$recorded", 0] }],
        },
        timestamp: { $ifNull: ["$received", "$createdAt"] },
        day: {
          $dateToString: {
            date: { $ifNull: ["$received", "$createdAt"] },
            timezone: "Europe/London",
            format: "%Y-%m-%d",
          },
        },
        paid: {
          $cond: [
            { $gt: ["$recorded", 0] },
            "$recorded",
            {
              $cond: [
                { $in: ["$paymentStatus", ["paid", "refunded"]] },
                "$price.totalMinor",
                0,
              ],
            },
          ],
        },
        refunds: { $ifNull: ["$refundsMinor", 0] },
        disputed: { $ifNull: ["$chargebackMinor", 0] },
      },
    },
    {
      $match: {
        paid: { $gt: 0 },
        ...(from || to
          ? {
              day: {
                ...(from ? { $gte: from } : {}),
                ...(to ? { $lte: to } : {}),
              },
            }
          : {}),
      },
    },
    {
      $set: {
        refunds: {
          $cond: [{ $eq: ["$paymentStatus", "refunded"] }, "$paid", "$refunds"],
        },
      },
    },
  ];
}
const totals = {
  $group: {
    _id: null,
    paid: { $sum: "$paid" },
    refunds: { $sum: "$refunds" },
    disputed: { $sum: "$disputed" },
    count: { $sum: 1 },
    estimated: { $sum: { $cond: ["$estimated", 1, 0] } },
  },
};
const empty: Totals = {
  paid: 0,
  refunds: 0,
  disputed: 0,
  count: 0,
  estimated: 0,
};
function grouped(key: string): PipelineStage.FacetPipelineStage[] {
  return [
    { $group: { _id: key, paid: { $sum: "$paid" }, count: { $sum: 1 } } },
    { $sort: { paid: -1, _id: 1 } },
  ];
}

export function paymentSeries(days: Group[], from: string, to: string) {
  const duration =
    Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const unit =
    duration <= 31
      ? "day"
      : duration <= 120
        ? "week"
        : duration <= 730
          ? "month"
          : "year";
  const key = (day: string) =>
    unit === "year"
      ? day.slice(0, 4)
      : unit === "month"
        ? day.slice(0, 7)
        : unit === "week"
          ? shiftDay(
              from,
              7 * Math.floor((Date.parse(day) - Date.parse(from)) / 604800000),
            )
          : day;
  const points = new Map<string, PaymentPoint>();
  for (let date = from; date <= to;) {
    const day = key(date);
    points.set(day, { day, paid: 0, count: 0 });
    if (unit === "year")
      date = String(Number(day) + 1).padStart(4, "0") + "-01-01";
    else if (unit === "month")
      date = shiftDay(day + "-28", 4).slice(0, 7) + "-01";
    else date = shiftDay(date, unit === "week" ? 7 : 1);
  }
  for (const entry of days) {
    const point = points.get(key(entry._id));
    if (point) {
      point.paid += entry.paid;
      point.count += entry.count;
    }
  }
  return { unit, points: [...points.values()] };
}
export async function paymentSnapshot(): Promise<PaymentSnapshot> {
  const today = londonDate(),
    start = shiftDay(today, -6);
  const [data] = await Booking.aggregate<Result>([
    ...paymentPipeline({}, ""),
    {
      $facet: {
        totals: [totals],
        days: [
          { $match: { day: { $gte: start, $lte: today } } },
          ...grouped("$day"),
        ],
      },
    },
  ]);
  return {
    ...(data.totals[0] ?? empty),
    recent: paymentSeries(data.days, start, today).points,
  };
}
export async function paymentReport(
  period: ReportPeriod,
  q: string,
  offset: number,
) {
  const [data] = await Booking.aggregate<Result>([
    ...paymentPipeline(period, q),
    {
      $facet: {
        totals: [totals],
        days: grouped("$day"),
        statuses: grouped("$status"),
        services: grouped("$kind"),
        rows: [
          { $sort: { timestamp: -1, _id: -1 } },
          { $skip: offset },
          { $limit: adminPageSize },
        ],
      },
    },
  ]);
  const today = londonDate();
  const days = data.days.map((item) => item._id).sort();
  const to = period.to || today;
  const from = period.from || days[0] || shiftDay(to, -6);
  return {
    ...(data.totals[0] ?? empty),
    ...paymentSeries(data.days, from, to),
    statuses: data.statuses,
    services: data.services,
    rows: data.rows,
  };
}

export function paymentRows(period: ReportPeriod, q: string) {
  return Booking.aggregate<PaymentRow>([
    ...paymentPipeline(period, q),
    { $sort: { timestamp: -1, _id: -1 } },
  ])
    .allowDiskUse(true)
    .cursor({ batchSize: 250 });
}
