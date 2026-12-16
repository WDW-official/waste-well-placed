import type { PipelineStage } from "mongoose";
import { Booking, Quote } from "./models";
import { Assignment, DriverApplication } from "./operations/models";
import { permitted } from "./operations/policy";
import { adminPageSize } from "./admin-pagination";
import { literalSearch } from "./admin-search";
import { londonDate } from "./collection-slots";
import {
  paymentSeries,
  shiftDay,
  validDay,
  type ReportPeriod,
} from "./payment-report";

export const reports = {
  payments: {
    title: "Payments",
    permission: "finance",
    search: "Reference or job status",
  },
  jobs: {
    title: "Jobs",
    permission: "operations",
    search: "Reference, type or status",
  },
  quotes: {
    title: "Quotes",
    permission: "operations",
    search: "Reference, type or status",
  },
  drivers: {
    title: "Drivers",
    permission: "drivers",
    search: "Driver name or status",
  },
  assignments: {
    title: "Assignments",
    permission: "drivers",
    search: "Driver, job reference or status",
  },
} as const;
export type ReportName = keyof typeof reports;
export type Activity = Exclude<ReportName, "payments">;
export function availableReports(role: string) {
  return (Object.keys(reports) as ReportName[]).filter((key) =>
    permitted(role, reports[key].permission),
  );
}
export function validPeriod({ from = "", to = "" }: ReportPeriod) {
  const today = londonDate();
  return (
    (!from || validDay(from)) &&
    (!to || validDay(to)) &&
    from <= (to || today) &&
    to <= today
  );
}
export const activityFields = {
  jobs: [
    "Job",
    "Created",
    "Status",
    "Type",
    "Payment",
    "Scheduled",
    "Job value (GBP)",
  ],
  quotes: [
    "Quote",
    "Created",
    "Status",
    "Type",
    "Valid until",
    "Quote value (GBP)",
  ],
  drivers: [
    "Driver",
    "Submitted",
    "Status",
    "Based in",
    "Van size",
    "Reviewed",
  ],
  assignments: ["Job", "Offered", "Status", "Driver", "Accepted"],
};
type ActivityRow = {
  _id: unknown;
  reference: string;
  day: string;
  status: string;
  kind?: string;
  paymentStatus?: string;
  amount?: number;
  extraDate?: Date;
  driver?: string;
  location?: string;
  van?: string;
  bookingId?: unknown;
};
export function activityValues(name: Activity, row: ActivityRow) {
  const columns = [row.reference, row.day, row.status];
  const date = row.extraDate ? londonDate(row.extraDate) : "";
  const amount = row.amount == null ? "" : (row.amount / 100).toFixed(2);
  switch (name) {
    case "jobs":
      return [...columns, row.kind, row.paymentStatus, date, amount];
    case "quotes":
      return [...columns, row.kind, date, amount];
    case "drivers":
      return [...columns, row.location, row.van, date];
    case "assignments":
      return [...columns, row.driver, date];
  }
}
const models = {
  jobs: Booking,
  quotes: Quote,
  drivers: DriverApplication,
  assignments: Assignment,
};
function activityPipeline(
  name: Activity,
  { from, to }: ReportPeriod,
  q: string,
): PipelineStage[] {
  const stages: PipelineStage[] = [];
  if (name === "drivers") stages.push({ $match: { status: { $ne: "draft" } } });
  const timestamp =
    name === "drivers"
      ? { $ifNull: ["$submittedAt", "$createdAt"] }
      : "$createdAt";
  stages.push({
    $set: {
      timestamp,
      day: {
        $dateToString: {
          date: timestamp,
          format: "%Y-%m-%d",
          timezone: "Europe/London",
        },
      },
    },
  });
  if (from || to)
    stages.push({
      $match: {
        day: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) },
      },
    });
  if (name === "assignments")
    stages.push(
      {
        $lookup: {
          from: DriverApplication.collection.name,
          localField: "driverId",
          foreignField: "userId",
          pipeline: [{ $project: { legalName: 1 } }],
          as: "applicants",
        },
      },
      {
        $lookup: {
          from: Booking.collection.name,
          localField: "bookingId",
          foreignField: "_id",
          pipeline: [{ $project: { reference: 1 } }],
          as: "jobs",
        },
      },
    );
  const fields = {
    jobs: {
      kind: 1,
      paymentStatus: 1,
      amount: "$price.totalMinor",
      extraDate: "$scheduledAt",
    },
    quotes: { kind: 1, amount: "$totalMinor", extraDate: "$validUntil" },
    drivers: {
      reference: { $ifNull: ["$legalName", "Unnamed applicant"] },
      location: "$basedIn",
      van: "$vanSize",
      extraDate: "$reviewedAt",
    },
    assignments: {
      reference: {
        $ifNull: [{ $first: "$jobs.reference" }, { $toString: "$bookingId" }],
      },
      driver: {
        $ifNull: [{ $first: "$applicants.legalName" }, "Unknown driver"],
      },
      bookingId: 1,
      extraDate: "$acceptedAt",
    },
  };
  stages.push({
    $project: {
      reference: 1,
      status: 1,
      day: 1,
      timestamp: 1,
      ...fields[name],
    },
  });
  if (q)
    stages.push({
      $match: {
        $or: ["reference", "status", "kind", "paymentStatus", "driver"].map(
          (field) => ({
            [field]: literalSearch(
              field.endsWith("tatus") ? q.replaceAll(" ", "_") : q,
            ),
          }),
        ),
      },
    });
  return stages;
}
export function activityRows(name: Activity, period: ReportPeriod, q: string) {
  return models[name]
    .aggregate<ActivityRow>([
      ...activityPipeline(name, period, q),
      { $sort: { timestamp: -1, _id: -1 } },
    ])
    .allowDiskUse(true)
    .cursor({ batchSize: 250 });
}
type Bucket = { _id: string; count: number };
export async function activityReport(
  name: Activity,
  period: ReportPeriod,
  q: string,
  offset: number,
) {
  const [result] = await models[name].aggregate<{
    days: Bucket[];
    statuses: Bucket[];
    rows: ActivityRow[];
  }>([
    ...activityPipeline(name, period, q),
    {
      $facet: {
        days: [
          { $group: { _id: "$day", count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        statuses: [
          { $group: { _id: "$status", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        rows: [
          { $sort: { timestamp: -1, _id: -1 } },
          { $skip: offset },
          { $limit: adminPageSize },
        ],
      },
    },
  ]);
  const count = result.statuses.reduce((total, b) => total + b.count, 0);
  const to = period.to || londonDate();
  const from = period.from || result.days[0]?._id || shiftDay(to, -6);
  return {
    ...result,
    count,
    ...paymentSeries(
      result.days.map((d) => ({ ...d, paid: 0 })),
      from,
      to,
    ),
  };
}
