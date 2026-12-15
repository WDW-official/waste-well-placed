import {
  driverDocuments,
  reviewOptions,
  reviewChecks,
} from "@/lib/operations/driver-review";
import type { ClientSession } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import {
  DriverApplication,
  OperationsPolicy,
  UploadAsset,
  Assignment,
} from "@/lib/operations/models";
import {
  requireUser,
  requireCondition,
  decryptIdentity,
} from "@/lib/operations/security";
import { checksSchema, objectId } from "@/lib/operations/validation";
import { driverProfileProblems } from "@/lib/operations/policy";
import { audit, notify, notifyStaff } from "@/lib/operations/events";
import { queueDriverAccess } from "@/lib/operations/driver-access";
import { User } from "@/lib/models";
import { ensureSameOrigin, fail, ok, errorResponse } from "@/lib/http";
type Applicant = NonNullable<Awaited<ReturnType<typeof readApplicant>>>;
function readApplicant(id: string) {
  return DriverApplication.findById(id).lean().exec();
}
async function blockers(app: Applicant, session?: ClientSession) {
  const policy = await OperationsPolicy.findOne({ key: "operations" }).session(
    session ?? null,
  );
  const issues = driverProfileProblems(
    app,
    new Date(),
    policy?.minAge,
    policy?.maxPoints,
  );
  if (!policy?.approved)
    issues.unshift("The owner must approve the operations policy.");
  if (app.hasFullUkLicence !== true)
    issues.push("Confirm a full UK driving licence.");
  if (
    !app.capacityM3 ||
    !app.capacityKg ||
    !app.vehicleTaxConfirmed ||
    !app.vehicleRegistration
  )
    issues.push(
      app.ownsVan === false
        ? "Assign a checked company vehicle."
        : "Confirm vehicle registration, tax and capacity.",
    );
  const assets = await UploadAsset.find({
    _id: { $in: app.documents.map((d) => d.assetId) },
    ownerId: app.userId,
    purpose: "driver_document",
    deletedAt: { $exists: false },
  })
    .select("_id")
    .session(session ?? null)
    .lean();
  const ids = new Set(assets.map((a) => String(a._id)));
  for (const [kind, label] of Object.entries(driverDocuments)) {
    const doc = app.documents.find((d) => d.kind === kind);
    if (!doc || !ids.delete(String(doc.assetId)))
      issues.push(label + " needs a separate, available upload.");
    else if (doc.expiresAt && doc.expiresAt.getTime() <= Date.now())
      issues.push(label + " has expired.");
  }
  return issues;
}
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireUser("drivers");
    await connectDB();
    const application = await readApplicant(objectId.parse((await params).id));
    requireCondition(application, "Application not found", 404);
    const account = await User.findById(application.userId)
      .select("email name driverPasswordPending")
      .lean();
    let drivingCheck:
      { licenceLastEight: string; dvlaCheckCode: string } | undefined;
    if (new URL(req.url).searchParams.get("identity") === "1") {
      const reviewer = await requireUser("drivers");
      const protectedData = await DriverApplication.findById(
        application._id,
      ).select("+licenceLastEight +dvlaCheckCode");
      if (protectedData?.licenceLastEight && protectedData.dvlaCheckCode)
        drivingCheck = {
          licenceLastEight: decryptIdentity(protectedData.licenceLastEight),
          dvlaCheckCode: decryptIdentity(protectedData.dvlaCheckCode),
        };
      await audit(
        reviewer.id,
        "driver.driving_check_accessed",
        String(application._id),
      );
    }
    requireCondition(account, "Driver account not found", 404);
    const live = await Assignment.exists({
      driverId: application.userId,
      live: true,
    });
    return ok({
      application: { ...application, draft: undefined },
      account,
      drivingCheck,
      blockers: await blockers(application),
      live: !!live,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await requireUser("drivers");
    const id = objectId.parse((await params).id);
    const data = z
      .object({
        status: z.enum([
          "driving_review",
          "vehicle_review",
          "compliance_review",
          "more_information",
          "rejected",
          "active",
          "suspended",
        ]),
        version: z.number().int().nonnegative(),
        note: z.string().trim().min(5).max(2000),
        checks: checksSchema,
      })
      .parse(await req.json());
    const db = await connectDB();
    await db.connection.transaction(async (session) => {
      const driver = await DriverApplication.findOne({
        _id: id,
        version: data.version,
      }).session(session);
      requireCondition(
        driver && driver.status !== "draft",
        "Application changed or has not been submitted",
        409,
      );
      requireCondition(
        String(driver.userId) !== user.id,
        "You cannot review your own driver profile",
        403,
      );
      requireCondition(
        reviewOptions(driver.status).includes(data.status),
        "Choose a valid decision for the current application stage.",
        409,
      );
      if (data.status === "active") {
        const issues = await blockers(driver.toObject(), session);
        for (const check of reviewChecks)
          if (!data.checks[check])
            issues.push("Complete the " + check + " check.");
        requireCondition(!issues.length, issues.join(" "));
      }
      if (driver.status === "active" && data.status !== "suspended") {
        requireCondition(
          !(await Assignment.exists({
            driverId: driver.userId,
            live: true,
          }).session(session)),
          "Resolve the live assignment before requesting changes.",
          409,
        );
      }
      const changed = await DriverApplication.updateOne(
        { _id: id, version: data.version },
        {
          $set: {
            status: data.status,
            checks: data.checks,
            reviewedBy: user.id,
            reviewedAt: new Date(),
            reviewNotes: data.note,
            online: false,
          },
          $inc: { version: 1 },
        },
        { session },
      );
      requireCondition(
        changed.modifiedCount,
        "Application changed. Refresh.",
        409,
      );
      await audit(
        user.id,
        `driver.${data.status}`,
        id,
        { note: data.note, checks: data.checks },
        session,
      );
      const account = await User.findById(driver.userId)
        .session(session)
        .lean();
      requireCondition(
        account?.role === "driver",
        "Driver account unavailable",
        409,
      );
      if (data.status === "suspended") {
        const live = await Assignment.findOne({
          driverId: driver.userId,
          live: true,
        }).session(session);
        if (live)
          await notifyStaff(
            "suspension:" + id + ":" + data.version,
            "dispatch_attention",
            String(live.bookingId),
            "Driver suspended during a live assignment. Review the collection immediately.",
            "/admin/jobs/" + live.bookingId,
            session,
          );
      }
      if (data.status === "more_information" && account.driverPasswordPending) {
        await queueDriverAccess(
          String(driver.userId),
          account.email,
          "application",
          session,
          data.note,
        );
      } else if (data.status === "active" && account.driverPasswordPending) {
        await queueDriverAccess(
          String(driver.userId),
          account.email,
          "password_setup",
          session,
          data.note,
        );
      } else
        await notify(
          {
            key: `driver:${id}:${data.version}`,
            event: "driver_review",
            reference: id,
            recipientId: String(driver.userId),
            email: account?.email,
            subject: "Your driver application has an update",
            message: `Application status: ${data.status.replaceAll("_", " ")}. ${data.note}`,
            href: "/driver/apply",
          },
          session,
        );
    });
    return ok({ updated: true });
  } catch (error) {
    return errorResponse(error);
  }
}
