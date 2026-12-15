import { expireOffers } from "@/lib/operations/dispatch";
import type { Schema } from "mongoose";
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
    const search = (params.get("q") ?? "")
      .slice(0, 100)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const status = params.get("status");
    const statusModels: Record<string, { schema: Schema }> = {
      jobs: Booking,
      quotes: Quote,
      drivers: DriverApplication,
      payouts: Payout,
      issues: Issue,
      notifications: Notification,
    };
    const statuses: string[] =
      view === "enquiries"
        ? ["new"]
        : view === "facilities"
          ? ["active", "inactive"]
          : view === "policy"
            ? []
            : statusModels[view].schema.path("status").options.enum;
    let rows: unknown[] = [];
    if (view === "jobs")
      rows = await Booking.find({
        ...(search
          ? {
              $or: [
                { reference: new RegExp(search, "i") },
                { "address.postcode": new RegExp(search, "i") },
                { "contact.email": new RegExp(search, "i") },
              ],
            }
          : {}),
        ...(status ? { status } : {}),
      })
        .sort({ createdAt: -1, _id: -1 })
        .limit(100)
        .lean();
    if (view === "quotes")
      rows = await Quote.find({
        ...(search ? { reference: new RegExp(search, "i") } : {}),
        ...(status ? { status } : {}),
      })
        .sort({ createdAt: -1, _id: -1 })
        .limit(100)
        .lean();
    if (view === "drivers")
      rows = await DriverApplication.find({
        ...(status ? { status } : {}),
        ...(search
          ? {
              $or: ["legalName", "phone", "postcode", "basedIn"].map((key) => ({
                [key]: new RegExp(search, "i"),
              })),
            }
          : {}),
      })
        .select("legalName phone postcode basedIn ownsVan status submittedAt")
        .sort({ submittedAt: -1, _id: -1 })
        .limit(100)
        .lean();
    if (view === "facilities")
      rows = await Facility.find(status ? { active: status === "active" } : {})
        .sort({ name: 1 })
        .limit(100)
        .lean();
    if (view === "payouts")
      rows = await Payout.find({ ...(status ? { status } : {}) })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
    if (view === "issues")
      rows = await Issue.find({ ...(status ? { status } : {}) })
        .sort({ dueAt: 1 })
        .limit(100)
        .lean();
    if (view === "policy")
      rows = [
        await OperationsPolicy.findOne({ key: "operations" }).lean(),
      ].filter(Boolean);
    if (view === "notifications")
      rows = await Notification.find({
        recipientId: user.id,
        ...(status ? { status } : {}),
      })
        .select("event subject message status attempts createdAt href")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
    if (view === "enquiries")
      rows = await Enquiry.find(status ? { status } : {})
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
    const canDispatch = permitted(user.role, "operations");
    const [openQuotes] = canDispatch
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
    const counts = canDispatch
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
    return ok({ rows, counts, canDispatch, statuses });
  } catch (error) {
    return errorResponse(error);
  }
}
