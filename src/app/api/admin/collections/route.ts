import { adminRows, adminSearch } from "@/lib/admin-search";
import type { Model } from "mongoose";
import { getSession, isStaff } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  Booking,
  Quote,
  User,
  Zone,
  Slot,
  Service,
  Catalog,
  Enquiry,
  Post,
  Organization,
} from "@/lib/models";
import { ok, fail, errorResponse, ensureSameOrigin } from "@/lib/http";
import { z } from "zod";
import { Tariff, Review } from "@/lib/workflow-models";
import { initialisePriceBook } from "@/lib/catalog";
import { adminEditableFields } from "@/lib/admin-resource-fields";
import { adminRecordSchemas } from "@/lib/admin-records";
const collections: Record<string, Model<unknown>> = {
  bookings: Booking,
  quotes: Quote,
  users: User,
  zones: Zone,
  slots: Slot,
  services: Service,
  catalog: Catalog,
  enquiries: Enquiry,
  posts: Post,
  organizations: Organization,
  tariffs: Tariff,
  reviews: Review,
} as unknown as Record<string, Model<unknown>>;
const allowed = [
  "bookings",
  "quotes",
  "users",
  "zones",
  "slots",
  "services",
  "catalog",
  "enquiries",
  "posts",
  "organizations",
  "tariffs",
  "reviews",
] as const;
export async function GET(req: Request) {
  try {
    const u = await getSession();
    if (!u || !isStaff(u.role)) return fail("Forbidden", 403);
    const params = new URL(req.url).searchParams;
    const name = z.enum(allowed).parse(params.get("name"));
    await connectDB();
    if (["tariffs", "catalog"].includes(name)) await initialisePriceBook();
    if (name === "zones" && params.get("options") === "1")
      return ok({
        rows: await Zone.find().select("name").sort({ name: 1, _id: 1 }).lean(),
      });
    const groupFields: Record<string, string> = {
      users: "role",
      tariffs: "active",
      catalog: "active",
      slots: "active",
      zones: "active",
      posts: "published",
      reviews: "approved",
    };
    const { rows, count, page, breakdown } = await adminRows(
      collections[name],
      adminSearch(name, params.get("q")),
      params,
      name === "users" ? "name email phone role createdAt updatedAt" : "",
      undefined,
      groupFields[name],
    );
    return ok({
      rows,
      count,
      page,
      breakdown,
      editableFields:
        name === "bookings" || ["admin", "superadmin"].includes(u.role)
          ? (adminEditableFields[name] ?? [])
          : [],
      canCreate: ["admin", "superadmin"].includes(u.role),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  const u = await getSession();
  if (!u || !["admin", "superadmin"].includes(u.role))
    return fail("Forbidden", 403);
  try {
    const { name, record } = z
      .object({
        name: z.enum([
          "zones",
          "slots",
          "services",
          "catalog",
          "tariffs",
          "posts",
        ]),
        record: z.record(z.unknown()),
      })
      .parse(await req.json());
    await connectDB();
    const model = collections[name];
    const validated = adminRecordSchemas[name].parse(record);
    if (
      name === "slots" &&
      (validated as { zoneId?: string }).zoneId &&
      !(await Zone.exists({ _id: (validated as { zoneId: string }).zoneId }))
    )
      return fail("Service area not found", 422);
    const created = await model.create(validated);
    return ok({ id: String(created._id) }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
