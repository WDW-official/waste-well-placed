import { blankOrUKPhone } from "@/lib/uk-phone";
import { personalDocuments } from "@/lib/operations/driver-review";
import { expireOffers } from "@/lib/operations/dispatch";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { DriverApplication, Assignment } from "@/lib/operations/models";
import {
  requireUser,
  requireCondition,
  encryptIdentity,
} from "@/lib/operations/security";
import { applicationSchema, coveragePrompt } from "@/lib/operations/validation";
import { ownAssets } from "@/lib/operations/assets";
import { audit, notifyStaff } from "@/lib/operations/events";
import { ensureSameOrigin, fail, ok, errorResponse } from "@/lib/http";
export async function GET() {
  try {
    const user = await requireUser();
    requireCondition(user.role === "driver", "Driver account required", 403);
    await connectDB();
    const application = await DriverApplication.findOne({
      userId: user.id,
    }).lean();
    return ok({ application });
  } catch (error) {
    return errorResponse(error);
  }
}
export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const user = await requireUser();
    requireCondition(user.role === "driver", "Driver account required", 403);
    const body = z
      .object({
        action: z.enum(["draft", "submit", "renew"]),
        version: z.number().int().nonnegative(),
        data: z.record(z.unknown()),
      })
      .parse(await req.json());
    requireCondition(
      JSON.stringify(body.data).length < 50_000,
      "Application is too large",
    );
    const allowedKeys = Object.keys(applicationSchema.innerType().shape);
    const draft = Object.fromEntries(
      Object.entries(body.data).filter(
        ([key]) =>
          allowedKeys.includes(key) &&
          !["licenceLastEight", "dvlaCheckCode"].includes(key),
      ),
    );
    if (body.action === "draft" && draft.phone !== undefined)
      draft.phone = z.object({ phone: blankOrUKPhone }).parse(draft).phone;
    const data =
      body.action === "submit" ? applicationSchema.parse(body.data) : undefined;
    if (data) draft.phone = data.phone;
    if (data)
      await ownAssets(
        data.documents.map((document) => document.assetId),
        user.id,
        "driver_document",
      );
    const db = await connectDB();
    if (body.action === "renew") await expireOffers({ driverId: user.id });
    await db.connection.transaction(async (session) => {
      const previous = await DriverApplication.findOne({
        userId: user.id,
        version: body.version,
      }).session(session);
      requireCondition(
        previous,
        "Application changed. Reload the application.",
        409,
      );
      if (body.action === "renew") {
        requireCondition(
          ["active", "expired"].includes(previous.status),
          "Contact operations to reopen your application.",
          409,
        );
        requireCondition(
          previous.status === "expired" ||
            !(await Assignment.exists({
              driverId: user.id,
              live: true,
            }).session(session)),
          "Contact operations about your current assignment before renewing.",
          409,
        );
        await DriverApplication.updateOne(
          { _id: previous._id, version: body.version },
          {
            $set: {
              online: false,
              status: "more_information",
              reviewNotes: "Update your documents and resubmit for review.",
            },
            $inc: { version: 1 },
          },
          { session },
        );
        await audit(
          user.id,
          "driver.renewal_started",
          String(previous._id),
          {},
          session,
        );
        return;
      }
      const retainedDocuments = [];
      if (data) {
        requireCondition(
          new Set(data.documents.map((d) => d.assetId)).size ===
            data.documents.length,
          "Use a separate upload for each document.",
        );
        if (!data.ownsVan) {
          requireCondition(
            data.documents.every((d) => personalDocuments.includes(d.kind)),
            "Operations must supply the company vehicle documents.",
          );
          if (previous.ownsVan === false && previous.vehicleRegistration) {
            const retained = previous.documents.filter(
              (d) => !personalDocuments.includes(d.kind ?? ""),
            );
            for (const doc of retained)
              retainedDocuments.push({
                kind: doc.kind as (typeof data.documents)[number]["kind"],
                assetId: String(doc.assetId),
              });
          }
        }
      }
      const changed = await DriverApplication.findOneAndUpdate(
        {
          userId: user.id,
          version: body.version,
          status: { $in: ["draft", "more_information"] },
        },
        {
          $set: {
            draft,
            ...(data
              ? {
                  ...data,
                  documents: [...data.documents, ...retainedDocuments],
                  licenceLastEight: encryptIdentity(data.licenceLastEight),
                  dvlaCheckCode: encryptIdentity(data.dvlaCheckCode),
                  status: "submitted",
                  submittedAt: new Date(),
                  checks: {
                    identity: false,
                    licence: false,
                    insurance: false,
                    carrier: false,
                    vehicle: false,
                    contract: false,
                  },
                }
              : {}),
          },
          $inc: { version: 1 },
        },
        { session, new: true },
      );
      requireCondition(
        changed,
        "Application changed or is already under review",
        409,
      );
      if (data) {
        await audit(
          user.id,
          "driver.application_submitted",
          String(changed._id),
          {},
          session,
        );
        await notifyStaff(
          `application:${changed._id}:${changed.version}`,
          "driver_application",
          String(changed._id),
          "A driver application needs human review.",
          `/admin/drivers/${changed._id}`,
          session,
          "drivers",
        );
      }
    });
    return ok({ saved: true, version: body.version + 1 });
  } catch (error) {
    if (
      error instanceof z.ZodError &&
      error.issues.some((issue) => issue.path[0] === "coveragePrefixes")
    )
      return fail(
        `Check your coverage on Availability. ${coveragePrompt}`,
        422,
      );
    return errorResponse(error);
  }
}
