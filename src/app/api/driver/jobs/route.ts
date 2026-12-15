import { requireUser, requireCondition } from "@/lib/operations/security";
import { connectDB } from "@/lib/db";
import {
  Assignment,
  Issue,
  DriverApplication,
  Evidence,
  Facility,
  Notification,
  OperationsPolicy,
  Payout,
} from "@/lib/operations/models";
import { Booking } from "@/lib/models";
import { expireOffers } from "@/lib/operations/dispatch";
import { driverEligible, eligibilityProblems } from "@/lib/operations/policy";
import { ok, errorResponse } from "@/lib/http";
export async function GET() {
  try {
    const user = await requireUser();
    requireCondition(user.role === "driver", "Driver account required", 403);
    requireCondition(
      !user.driverPasswordPending,
      "Set your password using the approval email before accessing driver work.",
      403,
    );
    await connectDB();
    await expireOffers({ driverId: user.id });
    const profile = await DriverApplication.findOne({ userId: user.id })
      .select(
        "status legalName basedIn phone postcode vehicleRegistration vehicleMakeModel coveragePrefixes online availableUntilAt reviewNotes checks hasFullUkLicence dateOfBirth points disqualified licenceExpiresAt motExpiresAt insuranceExpiresAt carrierExpiresAt",
      )
      .lean();
    const policy = await OperationsPolicy.findOne({ key: "operations" }).lean();
    const eligible = !!(
      profile &&
      policy?.approved &&
      driverEligible(profile, new Date(), policy.minAge, policy.maxPoints)
    );
    const reasons =
      profile && profile.status === "active"
        ? eligibilityProblems(
            profile,
            new Date(),
            policy?.minAge,
            policy?.maxPoints,
          )
        : [];
    if (!policy?.approved) reasons.push("Operations policy awaiting approval");
    if (profile)
      profile.online = !!(
        eligible &&
        profile.online &&
        profile.availableUntilAt &&
        profile.availableUntilAt.getTime() > Date.now()
      );
    const assignments = await Assignment.find({
      driverId: user.id,
      live: true,
      $or: [{ status: { $ne: "offered" } }, { expiresAt: { $gt: new Date() } }],
    })
      .select("bookingId facilityId status version offerMinor expiresAt")
      .lean();
    const jobs = [];
    for (const assignment of eligible ? assignments : []) {
      const booking = await Booking.findById(assignment.bookingId)
        .select(
          "reference address scheduledAt status contact photos expectedWeightKg expectedVolumeM3 wasteType",
        )
        .lean();
      if (!booking) continue;
      const facility = await Facility.findById(assignment.facilityId)
        .select("name address postcode wasteTypes")
        .lean();
      const evidence = await Evidence.findOne({
        assignmentId: assignment._id,
      })
        .select(
          "beforeAssetIds afterAssetIds receiptAssetId receiptNumber wasteDescription ewcCode weightKg deliveredAt verificationNote",
        )
        .lean();
      // An unaccepted offer exposes zone/load/pay, never full customer contact or private photos.
      jobs.push({
        assignment,
        booking:
          booking && assignment.status === "offered"
            ? {
                reference: booking.reference,
                address: {
                  postcode: booking.address?.postcode
                    ?.replace(/\s/g, "")
                    .slice(0, -3),
                },
                scheduledAt: booking.scheduledAt,
                status: booking.status,
                expectedWeightKg: booking.expectedWeightKg,
                expectedVolumeM3: booking.expectedVolumeM3,
                wasteType: booking.wasteType,
              }
            : booking,
        facility,
        evidence,
      });
    }
    const payouts = await Payout.find({ driverId: user.id })
      .select(
        "bookingId assignmentId offeredMinor adjustments.amountMinor adjustments.reason status paidAt scheduledAt transferReference holdReason createdAt",
      )
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const history = await Assignment.find({
      _id: { $in: payouts.map((p) => p.assignmentId) },
      driverId: user.id,
      acceptedAt: { $exists: true },
    })
      .select("status")
      .lean();
    const references = await Booking.find({
      _id: { $in: payouts.map((p) => p.bookingId) },
    })
      .select("reference scheduledAt")
      .lean();
    const ledger = payouts.flatMap((p) => {
      const assignment = history.find(
        (a) => String(a._id) === String(p.assignmentId),
      );
      if (
        !assignment ||
        ["cancelled", "rejected", "timed_out"].includes(assignment.status)
      )
        return [];
      const job = references.find((b) => String(b._id) === String(p.bookingId));
      return [
        {
          ...p,
          reference: job?.reference,
          collectionAt: job?.scheduledAt,
          completed: assignment.status === "approved",
        },
      ];
    });
    const issues = await Issue.find({ openedBy: user.id })
      .select("kind status note resolution createdAt bookingId")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const notifications = await Notification.find({ recipientId: user.id })
      .select("event subject message createdAt")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    return ok({
      profile: profile && {
        status: profile.status,
        legalName: profile.legalName,
        online: profile.online,
        availableUntilAt: profile.availableUntilAt,
        reviewNotes: profile.reviewNotes,
        coveragePrefixes: profile.coveragePrefixes,
        vehicleRegistration: profile.vehicleRegistration,
        vehicleMakeModel: profile.vehicleMakeModel,
        licenceExpiresAt: profile.licenceExpiresAt,
        motExpiresAt: profile.motExpiresAt,
        insuranceExpiresAt: profile.insuranceExpiresAt,
        carrierExpiresAt: profile.carrierExpiresAt,
      },
      eligible,
      reasons,
      jobs,
      payouts: ledger,
      issues,
      notifications,
      paused: !eligible && assignments.length > 0,
      pushKey: process.env.DRIVER_PUSH_PRIVATE_KEY
        ? process.env.DRIVER_PUSH_PUBLIC_KEY
        : undefined,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
