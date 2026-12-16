import { paymentSnapshot } from "@/lib/payment-report";
import { adminRows, adminSearch } from "@/lib/admin-search";
import { expireOffers } from "@/lib/operations/dispatch";
import { Types, type Model } from "mongoose";
import { z } from "zod";
import { requireUser, requireCondition } from "@/lib/operations/security";
import { permitted, backoffice } from "@/lib/operations/policy";
import { connectDB } from "@/lib/db";
import { Booking, Quote, Enquiry } from "@/lib/models";
import {
  Assignment,
  DriverApplication,
  Facility,
  Issue,
  OperationsPolicy,
  Payout,
  Notification,
} from "@/lib/operations/models";
import { ok, errorResponse } from "@/lib/http";
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const params = new URL(req.url).searchParams;
    const view = z
      .enum([
        "jobs",
        "quotes",
        "drivers",
        "facilities",
        "payouts",
        "issues",
        "policy",
        "notifications",
        "enquiries",
      ])
      .parse(params.get("view") ?? "jobs");
    const permission =
      view === "drivers"
        ? "drivers"
        : view === "payouts"
          ? "finance"
          : view === "facilities"
            ? "verify"
            : view === "policy"
              ? "policy"
              : "operations";
    requireCondition(
      view === "jobs"
        ? backoffice(user.role)
        : permitted(user.role, permission),
      "Not permitted",
      403,
    );
    await connectDB();
    if (view === "jobs" && permitted(user.role, "operations"))
      await expireOffers();
    const status = params.get("status");
    const models = {
      jobs: Booking,
      quotes: Quote,
      drivers: DriverApplication,
      facilities: Facility,
      payouts: Payout,
      issues: Issue,
      notifications: Notification,
      enquiries: Enquiry,
      policy: OperationsPolicy,
    } as unknown as Record<string, Model<unknown>>;
    const model = models[view];
    const allowedStatuses: string[] =
      view === "enquiries"
        ? ["new"]
        : view === "facilities"
          ? ["active", "inactive"]
          : view === "policy"
            ? []
            : model.schema.path("status").options.enum;
    const query: Record<string, unknown> =
      view === "policy"
        ? { key: "operations" }
        : adminSearch(view, params.get("q"));
    if (view === "notifications")
      query.recipientId = new Types.ObjectId(user.id);
    // Offer statuses across all matching pages, before applying the status filter.
    const statusField = view === "facilities" ? "active" : "status";
    const available =
      view === "policy" ? [] : model.distinct(statusField, { ...query });
    const statusValue = (value: string) =>
      view === "facilities" ? value === "active" : value;
    // Payment state is independent of the collection's workflow status.
    const paymentStatuses: string[] =
      view === "jobs" ? ["pending", "paid", "failed"] : [];
    const payment = paymentStatuses.find(
      (value) => status === "payment:" + value,
    );
    const selectedStatus =
      status && (payment || allowedStatuses.includes(status)) ? status : "";
    if (payment) query.paymentStatus = payment;
    else if (selectedStatus) query[statusField] = statusValue(selectedStatus);
    const projections: Record<string, string> = {
      drivers: "legalName phone postcode basedIn ownsVan status submittedAt",
      notifications: "event subject message status attempts createdAt href",
      jobs: "reference contact address.postcode status paymentStatus paidMinor scheduledAt createdAt price.totalMinor photos.secureUrl refundsMinor chargebackMinor assignmentId",
      quotes:
        "reference customer address.postcode createdAt status totalMinor photos.secureUrl",
    };
    const sorts: Record<string, Record<string, 1 | -1>> = {
      drivers: { submittedAt: -1 },
      facilities: { name: 1 },
      issues: { dueAt: 1 },
    };
    const includePayments =
      view === "jobs" &&
      params.get("summary") === "1" &&
      permitted(user.role, "finance");
    const [{ rows, page, count, breakdown }, values, payments] =
      await Promise.all([
        adminRows(
          model,
          query,
          params,
          projections[view],
          sorts[view],
          view === "policy" ? undefined : statusField,
        ),
        available,
        includePayments ? paymentSnapshot() : undefined,
      ]);
    const present = new Set<unknown>(values);
    if (view === "jobs") present.add("completed");
    const statuses = allowedStatuses.filter((value) =>
      present.has(statusValue(value)),
    );
    const canDispatch = permitted(user.role, "operations");
    const summary = canDispatch && params.get("summary") !== "0";
    const [openQuotes] = summary
      ? await Quote.aggregate<{ count: number; totalMinor: number }>([
          {
            $match: {
              status: { $in: ["new", "reviewing", "awaiting_customer"] },
            },
          },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              totalMinor: { $sum: "$totalMinor" },
            },
          },
        ])
      : [];
    const counts = summary
      ? {
          quotes: openQuotes?.count ?? 0,
          openQuoteTotalMinor: openQuotes?.totalMinor ?? 0,
          unassigned: await Booking.countDocuments({
            paymentStatus: "paid",
            status: "confirmed",
            scheduledAt: { $type: "date" },
            refundsMinor: { $in: [0, null] },
            chargebackMinor: { $in: [0, null] },
            assignmentId: { $exists: false },
          }),
          active: await Assignment.countDocuments({ live: true }),
          driverApplications: await DriverApplication.countDocuments({
            status: {
              $in: [
                "submitted",
                "driving_review",
                "vehicle_review",
                "compliance_review",
                "more_information",
              ],
            },
          }),
          evidence: await Booking.countDocuments({
            status: "evidence_submitted",
          }),
          issues: await Issue.countDocuments({ status: "open" }),
          nextSevenDays: await Booking.countDocuments({
            scheduledAt: {
              $gte: new Date(),
              $lt: new Date(Date.now() + 7 * 86400_000),
            },
            status: { $nin: ["cancelled", "closed", "completed"] },
          }),
        }
      : {};
    return ok({
      rows,
      page,
      count,
      breakdown,
      counts,
      payments,
      canDispatch,
      statuses,
      paymentStatuses,
      selectedStatus,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
