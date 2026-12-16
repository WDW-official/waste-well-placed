import { POST as saveCompanySettings } from "@/app/api/operations/company/route";
import { POST as saveOwnerPolicy } from "@/app/api/operations/policy/route";
import { companyDraft } from "@/lib/company-draft";
import { GET as downloadReport } from "@/app/api/admin/reports/route";
import { activityReport } from "@/lib/admin-reports";
import {paymentReport,paymentSnapshot} from "@/lib/payment-report";
import {maintainDrivers} from "@/lib/operations/driver-maintenance";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose, { type Model } from "mongoose";
const scheduleAfter = vi.hoisted(() => vi.fn());
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: scheduleAfter,
}));
const provider = vi.hoisted(() => ({
  event: null as unknown,
  refund: vi.fn(),
  refundLookup: vi.fn(),
  charge: vi.fn(),
  checkout: vi.fn(),
  retrieve: vi.fn(),
}));
vi.mock("@/lib/stripe", () => ({
  stripeClient: () => ({
    webhooks: { constructEvent: () => provider.event },
    refunds: { create: provider.refund, retrieve: provider.refundLookup },
    charges: { retrieve: provider.charge },
    checkout: { sessions: { create: provider.checkout, retrieve: provider.retrieve } },
  }),
}));
const actor = vi.hoisted(() => ({
  id: "",
  role: "admin",
  email: "ops@example.test",
  name: "Test operator",
  organizationId: null as string | null,
}));
const createdSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({
  getSession: vi.fn(async () => actor),
  createSession: createdSession,
  isStaff: (role: string) =>
    ["admin", "superadmin", "dispatcher"].includes(role),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => undefined })),
}));
import { connectDB } from "@/lib/db";
import { GET as emailCron, POST as retryEmail } from "@/app/api/operations/email/route";
import { deliverNotifications, notify, notifyStaff } from "@/lib/operations/events";
import {
  Booking,
  Catalog,
  Organization,
  Quote,
  User,
  Audit,
  Zone,
  Slot,
  Hold,
  Payment,
} from "@/lib/models";
import {
  Assignment,
  DriverApplication,
  Evidence,
  Facility,
  OperationsPolicy,
  Payout,
  UploadAsset,
  Notification,
  Issue,
  RateLimit,
  ProviderEvent,
} from "@/lib/operations/models";
import {
  createOffer,
  acceptOffer,
  advanceJob,
  releaseOffer,
  saveEvidence,
} from "@/lib/operations/dispatch";
import { POST as verify } from "@/app/api/operations/jobs/[id]/route";
import { GET as operationsQueue } from "@/app/api/operations/route";
import { POST as verifyCheckout } from "@/app/api/payments/verify/route";
import { POST as webhook } from "@/app/api/payments/webhook/route";
import { POST as submitQuote } from "@/app/api/quotes/route";
import { PATCH as priceQuote } from "@/app/api/admin/quotes/[id]/route";
import { POST as decideQuote } from "@/app/api/quotes/[id]/route";
import { GET as privateAsset } from "@/app/api/assets/[id]/route";
import {GET as driverSnapshot} from "@/app/api/driver/jobs/route";
import {PATCH as changeAvailability} from "@/app/api/driver/availability/route";
import {POST as driverAction} from "@/app/api/driver/jobs/[id]/route";
import {POST as dispute} from "@/app/api/driver/disputes/route";
import {POST as changeApplication} from "@/app/api/driver/application/route";
import { PATCH as reviewDriver } from "@/app/api/admin/drivers/[id]/route";
import { POST as settle } from "@/app/api/operations/payouts/[id]/route";
import { POST as createBooking } from "@/app/api/bookings/route";
import { GET as publicLoadPrices } from "@/app/api/catalog/loads/route";
import { GET as publicItemPrices } from "@/app/api/catalog/items/route";
import { POST as registerDriver } from "@/app/api/driver/register/route";
import { POST as driverAccess } from "@/app/api/driver/access/route";
import { POST as requestDriverAccess } from "@/app/api/driver/request-access/route";
import { hashToken } from "@/lib/operations/security";
import bcrypt from "bcryptjs";
import {
  Tariff,
  CompanyProfile,
  BookingChange,
  RefundRequest,
  Invoice,
  Counter,
  Review,
} from "@/lib/workflow-models";
import { quotePrice } from "@/lib/catalog";
import { releaseExpiredHolds } from "@/lib/slot-holds";
import { PATCH as updatePending } from "@/app/api/bookings/[id]/route";
import { POST as startCheckout } from "@/app/api/payments/initialize/route";
import { POST as reserveSlot } from "@/app/api/slot-holds/route";
import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as resetPassword } from "@/app/api/auth/reset-password/route";
import { POST as requestChange } from "@/app/api/bookings/[id]/changes/route";
import { POST as reviewChange } from "@/app/api/operations/bookings/[id]/changes/route";
import { POST as issueInvoice } from "@/app/api/operations/bookings/[id]/invoice/route";
import { POST as companyVehicle } from "@/app/api/admin/drivers/[id]/vehicle/route";
import { processRefunds } from "@/lib/refunds";
import { GET as report } from "@/app/api/business/reports/route";
import { POST as onboardBusiness } from "@/app/api/operations/organizations/route";
import { PATCH as editAdminRecord } from "@/app/api/admin/record/route";
import {
  GET as adminCollections,
  POST as createAdminRecord,
} from "@/app/api/admin/collections/route";
import { GET as availableSlots } from "@/app/api/slots/route";
import { GET as publicExtraPrices } from "@/app/api/catalog/extras/route";
import { POST as estimateQuote } from "@/app/api/quotes/estimate/route";
let replica: MongoMemoryReplSet;
let driverId: string;
let bookingId: string;
let facilityId: string;
const models: Model<unknown>[] = [
  Booking,
  Catalog,
  Organization,
  Tariff,
  CompanyProfile,
  BookingChange,
  RefundRequest,
  Invoice,
  Counter,
  Review,
  Quote,
  User,
  Audit,
  Zone,
  Slot,
  Hold,
  Payment,
  Assignment,
  DriverApplication,
  Evidence,
  Facility,
  OperationsPolicy,
  Payout,
  UploadAsset,
  Notification,
  Issue,
  RateLimit,
  ProviderEvent,
] as unknown as Model<unknown>[];
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  process.env.MONGODB_URI = replica.getUri("wwp_operations_test");
  process.env.STRIPE_WEBHOOK_SECRET = "isolated-test-secret";
  await connectDB();
  for (const model of models) {
    await model.createCollection();
    await model.createIndexes();
  }
});
afterAll(async () => {
  await mongoose.disconnect();
  if (replica) await replica.stop();
  delete process.env.MONGODB_URI;
});
beforeEach(async () => {
  for (const model of models) await model.deleteMany({});
  actor.organizationId = null;
  delete process.env.STRIPE_SECRET_KEY;
  provider.refund.mockReset();
  provider.refundLookup.mockReset();
  provider.charge.mockReset();
  provider.checkout.mockReset();
  provider.retrieve.mockReset();
  const customer = await User.create({
    name: "Test customer",
    email: "customer@example.test",
    passwordHash: "not-a-login",
    role: "customer",
  });
  const staff = await User.create({
    name: "Test operator",
    email: "ops@example.test",
    passwordHash: "not-a-login",
    role: "admin",
  });
  actor.id = String(staff._id);
  actor.role = "admin";
  const driver = await User.create({
    name: "Test driver",
    email: "driver@example.test",
    passwordHash: "not-a-login",
    role: "driver",
  });
  driverId = String(driver._id);
  const future = new Date(Date.now() + 365 * 86400_000);
  await DriverApplication.create({
    userId: driver._id,
    status: "active",
    legalName: "Test driver",
    dateOfBirth: new Date("1990-01-01"),
    points: 0,
    disqualified: false,
    licenceExpiresAt: future,
    insuranceExpiresAt: future,
    carrierExpiresAt: future,
    motExpiresAt: future,
    checks: {
      identity: true,
      licence: true,
      insurance: true,
      carrier: true,
      vehicle: true,
      contract: true,
    },
    availableDays: [0, 1, 2, 3, 4, 5, 6],
    availableFrom: "00:00",
    availableUntil: "23:59",
    coveragePrefixes: ["SW1A"],
    wasteTypes: ["mixed"],
    capacityKg: 1000,
    capacityM3: 20,
    online: true,
    availableUntilAt: future,
  });
  await OperationsPolicy.create({
    key: "operations",
    approved: true,
    minAge: 21,
    maxPoints: 6,
    minimumMarginMinor: 1000,
  });
  const facility = await Facility.create({
    name: "Test facility only",
    permitReference: "TEST-NOT-A-REAL-PERMIT",
    active: true,
    checkedAt: new Date(),
    expiresAt: future,
    wasteTypes: ["mixed"],
  });
  facilityId = String(facility._id);
  const booking = await Booking.create({
    reference: `TEST-${Date.now()}`,
    userId: customer._id,
    paymentStatus: "paid",
    status: "confirmed",
    scheduledAt: new Date(Date.now() + 3600_000),
    price: { totalMinor: 12000, vatMinor: 2000 },
    address: { line1: "Test address", postcode: "SW1A 1AA" },
    expectedWeightKg: 200,
    expectedVolumeM3: 4,
    wasteType: "mixed",
  });
  bookingId = String(booking._id);
});
function offer() {
  return createOffer(actor.id, {
    bookingId,
    driverId,
    facilityId,
    driverMinor: 4000,
    disposalMinor: 2500,
    processorMinor: 300,
    contingencyMinor: 100,
    passThroughMinor: 0,
    minutes: 30,
  });
}
function request(body: unknown) {
  return new Request("https://example.test/api", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://example.test",
    },
    body: JSON.stringify(body),
  });
}
const adminInbox = "wastewellplaced.app@gmail.com";

it("delivers committed notifications once after response and holds legacy or expired messages", async () => {
  scheduleAfter.mockClear();
  const mail = vi.fn<typeof fetch>().mockImplementation(async () => new Response());
  vi.stubGlobal("fetch", mail);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NOTIFICATION_FROM_EMAIL", "bookings@example.test");
  vi.stubEnv("CRON_SECRET", "test-only");
  const message = { key: "test:new", event: "booking_created", reference: "test", subject: "Test", message: "Test", href: "/admin/jobs", email: "admin@example.test" };
  try {
    await Notification.create([{...message,key:"legacy"}, {...message,key:"expired", deliveryDeadline: new Date(0)}]);
    await mongoose.connection.transaction(async session => {
      await notify(message,session);
      expect(mail).not.toHaveBeenCalled();
    });
    expect(scheduleAfter).toHaveBeenCalledTimes(1);
    await scheduleAfter.mock.calls[0][0]();
    expect(mail).toHaveBeenCalledTimes(1);
    const cron = (secret: string) => emailCron(new Request("https://example.test/api/operations/email", {headers:{authorization:"Bearer "+secret}}));
    await notify({...message,key:"superseded",event:"password_reset",href:"/reset-password?token=obsolete"});
    expect((await cron("invalid")).status).toBe(403);
    expect(await (await cron("test-only")).json()).toEqual({accepted:0});
    const row = await Notification.findOne({key:message.key});
    expect(row?.status).toBe("sent");
    expect((await retryEmail(request({id:String(row?._id)}))).status).toBe(409);
    await notify({...message,key:"retry"});
    const retry = await Notification.findOneAndUpdate({key:"retry"},{$set:{status:"failed",nextAttemptAt:new Date(Date.now()+3600000)}});
    actor.role="dispatcher";
    expect((await retryEmail(request({id:String(retry?._id)}))).status).toBe(403);
    actor.role="admin";
    expect(await (await retryEmail(request({id:String(retry?._id)}))).json()).toEqual({accepted:1});
    expect(mail).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("delivers staff alerts to the shared inbox without a staff account", async () => {
  await User.deleteMany({ role: "admin" });
  const fetchEmail = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => new Response());
  vi.stubGlobal("fetch", fetchEmail);
  vi.stubEnv("NOTIFICATION_ADMIN_EMAIL", undefined);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NOTIFICATION_FROM_EMAIL", "bookings@example.test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.test");
  try {
    const queueAlert = () =>
      notifyStaff(
        "application:test:1",
        "driver_application",
        "TEST-APPLICATION",
        "A driver application needs human review.",
        "/admin/drivers/test",
        undefined,
        "drivers",
      );
    await queueAlert();
    await queueAlert();
    expect(await deliverNotifications()).toBe(1);
    expect(fetchEmail).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(fetchEmail.mock.calls[0][1]?.body));
    expect(payload).toMatchObject({
      to: [adminInbox],
      subject: "Waste Well Placed: New driver application",
      html: expect.stringContaining("https://example.test/admin/drivers/test"),
    });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("keeps the in-app alert and emails the shared inbox once when it is also a staff account", async () => {
  await User.updateOne({ _id: actor.id }, { $set: { email: adminInbox } });
  await notifyStaff(
    "booking:test:created",
    "booking_created",
    "TEST-JOB",
    "A collection has been created and is awaiting payment.",
    "/admin/jobs/test",
  );
  const alerts = await Notification.find({ email: adminInbox });
  expect(alerts).toHaveLength(1);
  expect(String(alerts[0].recipientId)).toBe(actor.id);
});

describe("admin record actions", () => {
  it("uses edited handling prices for the public form, loads and items", async () => {
    const list = () => adminCollections(new Request("https://example.test/api/admin/collections?name=tariffs"));
    expect((await list()).status).toBe(200);
    const edit = async (key: string, patch: Record<string, unknown>) => {
      const row = await Tariff.findOne({ key: "extra-" + key });
      expect(row).toBeTruthy();
      return (await editAdminRecord(request({ name: "tariffs", id: String(row!._id), patch }))).status;
    };
    actor.role = "dispatcher";
    expect(await edit("stairs", {priceMinor: 100})).toBe(403);
    actor.role = "admin";
    expect(await edit("stairs", {priceMinor: -1})).toBe(422);
    expect(await edit("stairs", {active: false})).toBe(422);
    expect(await edit("stairs", {priceMinor: 0})).toBe(200);
    expect(await edit("longCarry", {priceMinor: 1905})).toBe(200);
    expect(await edit("specialHandling", {priceMinor: 3210})).toBe(200);
    await list();
    const response = await publicExtraPrices();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect((await response.json()).extras.map((row: {price:number}) => row.price)).toEqual([0, 1905, 3210]);
    const options = { postcode: "SW1A 1AA", stairs:true, longCarry:true, specialHandling:false };
    expect((await quotePrice({...options,kind:"load",loadKey:"small"})).surchargeMinor).toBe(1905);
    expect((await quotePrice({...options,kind:"items",items:[{key:"chair",qty:1}]})).surchargeMinor).toBe(1905);
    expect((await quotePrice({...options,kind:"load",loadKey:"small",specialHandling:true})).surcharges.specialHandling).toBe(3210);
  });

  it("uses admin price changes for new item and load quotes", async () => {
    const item = await Catalog.create({
      key: "chair",
      title: "Chair",
      category: "Furniture",
      priceMinor: 7400,
      active: true,
    });
    const load = await Tariff.create({
      key: "garden-quarter",
      title: "Garden quarter load",
      priceMinor: 14900,
      active: true,
    });
    expect(
      (
        await editAdminRecord(
          request({
            name: "catalog",
            id: String(item._id),
            patch: { priceMinor: 9450 },
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await editAdminRecord(
          request({
            name: "tariffs",
            id: String(load._id),
            patch: { priceMinor: 17950 },
          }),
        )
      ).status,
    ).toBe(200);
    const loadResponse = await publicLoadPrices();
    expect(loadResponse.headers.get("Cache-Control")).toBe("no-store");
    expect(
      (await loadResponse.json()).loads.find(
        (row: { key: string }) => row.key === "garden-quarter",
      ).base,
    ).toBe(17950);
    const itemResponse = await publicItemPrices(
      new Request("https://example.test/api/catalog/items"),
    );
    expect(itemResponse.headers.get("Cache-Control")).toBe("no-store");
    expect(
      (await itemResponse.json()).items.find(
        (row: { key: string }) => row.key === "chair",
      ).price,
    ).toBe(9450);
    const base = {
      postcode: "SW1A 1AA",
      stairs: false,
      longCarry: false,
      specialHandling: false,
    };
    expect(
      (
        await quotePrice({
          ...base,
          kind: "items",
          items: [{ key: "chair", qty: 1 }],
        })
      ).subtotalMinor,
    ).toBe(9450);
    expect(
      (await quotePrice({ ...base, kind: "load", loadKey: "garden-quarter" }))
        .subtotalMinor,
    ).toBe(17950);
  });
  it("saves typed changes together and rejects immutable fields", async () => {
    const item = await Catalog.create({
      key: "modal-test",
      title: "Original item",
      category: "furniture",
      priceMinor: 5900,
      active: true,
    });
    const result = await editAdminRecord(
      request({
        name: "catalog",
        id: String(item._id),
        patch: { title: "Updated item", priceMinor: 6400, active: false },
      }),
    );
    expect(result.status).toBe(200);
    const saved = await Catalog.findById(item._id).lean();
    expect(saved).toMatchObject({
      title: "Updated item",
      priceMinor: 6400,
      active: false,
      key: "modal-test",
    });
    expect(
      await Audit.exists({
        action: "catalog.update",
        entityId: String(item._id),
      }),
    ).toBeTruthy();
    const invalid = await editAdminRecord(
      request({
        name: "catalog",
        id: String(item._id),
        patch: { key: "changed-key" },
      }),
    );
    expect(invalid.status).toBe(422);
  });

  it("updates reserved slot capacity without resubmitting or changing its dates", async () => {
    const zone = await Zone.create({
      name: "Modal test area",
      prefixes: ["E1"],
    });
    const start = new Date(Date.now() + 86400_000);
    const slot = await Slot.create({
      zoneId: zone._id,
      start,
      end: new Date(start.getTime() + 3600_000),
      capacity: 3,
      reservedCount: 1,
      active: true,
    });
    expect(
      (
        await editAdminRecord(
          request({
            name: "slots",
            id: String(slot._id),
            patch: { capacity: 4 },
          }),
        )
      ).status,
    ).toBe(200);
    expect((await Slot.findById(slot._id))?.start?.getTime()).toBe(
      start.getTime(),
    );
    expect(
      (
        await editAdminRecord(
          request({
            name: "slots",
            id: String(slot._id),
            patch: { start: new Date(start.getTime() + 1000).toISOString() },
          }),
        )
      ).status,
    ).toBe(409);
  });

  it("reports only permitted edits and keeps credentials out of user views", async () => {
    await User.updateOne(
      { _id: actor.id },
      {
        $set: {
          resetTokenHash: "private-reset-token",
          resetTokenExpiresAt: new Date(Date.now() + 3600_000),
        },
      },
    );
    const users = await adminCollections(
      new Request("https://example.test/api/admin/collections?name=users"),
    );
    const body = await users.json();
    expect(body.editableFields).toEqual([]);
    expect(JSON.stringify(body)).not.toContain("private-reset-token");
    expect(
      body.rows.every(
        (row: Record<string, unknown>) =>
          !("passwordHash" in row) && !("resetTokenHash" in row),
      ),
    ).toBe(true);
    actor.role = "dispatcher";
    const catalog = await adminCollections(
      new Request("https://example.test/api/admin/collections?name=catalog"),
    );
    expect((await catalog.json()).editableFields).toEqual([]);
    expect(
      (
        await editAdminRecord(
          request({
            name: "catalog",
            id: new mongoose.Types.ObjectId().toString(),
            patch: { title: "Forbidden edit" },
          }),
        )
      ).status,
    ).toBe(403);
  });
});

describe("Driver workspace and review",()=>{
 function asDriver(){actor.id=driverId;actor.role="driver"}
 it("releases expired offers and lets a driver return online",async()=>{
  const a=await offer();
  await Assignment.updateOne({_id:a._id},{expiresAt:new Date(0)});
  asDriver();
  expect((await changeAvailability(request({online:true,until:new Date(Date.now()+3600000).toISOString()}))).status).toBe(200);
  expect((await Booking.findById(bookingId))?.assignmentId).toBeUndefined();
  expect((await Assignment.findById(a._id))?.status).toBe("timed_out");
  await DriverApplication.updateOne({userId:driverId},{availableUntilAt:new Date(0)});
  const data=await (await driverSnapshot()).json();
  expect(data.profile.online).toBe(false);
  expect(data.payouts).toEqual([]);
 });
 it("keeps economics private and excludes declined offers from earnings",async()=>{
  const a=await offer();asDriver();
  const data=await (await driverSnapshot()).json();
  expect(data.jobs[0].assignment.economics).toBeUndefined();
  expect(data.jobs[0].booking.address.line1).toBeUndefined();
  await releaseOffer(String(a._id),"rejected",driverId,"Unavailable");
  expect((await (await driverSnapshot()).json()).payouts).toEqual([]);
 });
 it("blocks early starts, protects customer details when paused and accepts payment queries",async()=>{
  await Booking.updateOne({_id:bookingId},{scheduledAt:new Date(Date.now()+7*86400000)});
  const a=await offer();const id=String(a._id);await acceptOffer(id,driverId);asDriver();
  await expect(advanceJob(id,driverId,"en_route","Test",1)).rejects.toThrow("one hour");
  const payout=await Payout.findOne({driverId});
  const query={id:String(payout!._id),note:"Please review my offer"};
  expect((await dispute(request(query))).status).toBe(200);
  expect((await dispute(request(query))).status).toBe(409);
  await DriverApplication.updateOne({userId:driverId},{insuranceExpiresAt:new Date(0)});
  const data=await (await driverSnapshot()).json();
  expect(data.paused).toBe(true);
  expect(data.jobs).toEqual([]);
  expect(data.issues).toHaveLength(1);
  await maintainDrivers();
  expect((await DriverApplication.findOne({userId:driverId}))?.status).toBe("expired");
  expect(await Notification.exists({event:"dispatch_attention",reference:bookingId})).toBeTruthy();
  const version=(await DriverApplication.findOne({userId:driverId}))!.version;
  expect((await changeApplication(request({action:"renew",version,data:{}}))).status).toBe(200);
 });
 it("saves partial evidence and rejects a stale overwrite",async()=>{
  const a=await offer();const id=String(a._id);await acceptOffer(id,driverId);asDriver();
  const asset=await UploadAsset.create({publicId:"audit-photo",ownerId:driverId,purpose:"evidence",mime:"image/jpeg"});
  const save=()=>driverAction(request({action:"evidence",version:1,beforeAssetIds:[String(asset._id)],afterAssetIds:[]}),{params:Promise.resolve({id})});
  expect(await (await save()).json()).toMatchObject({version:2});
  expect((await save()).ok).toBe(false);
  expect((await Evidence.findOne())?.beforeAssetIds).toHaveLength(1);
 });
 it("requires a real file for each check and sends a correction link for pending applicants",async()=>{
  const app=await DriverApplication.findOne({userId:driverId});
  await User.updateOne({_id:driverId},{driverPasswordPending:true});
  await DriverApplication.updateOne({_id:app!._id},{status:"submitted",hasFullUkLicence:true,vehicleTaxConfirmed:true,vehicleRegistration:"TEST",documents:Array(8).fill({kind:"identity",assetId:driverId})});
  const review=(status:string)=>reviewDriver(request({status,version:0,checks:app!.checks,note:"Please replace the licence"}),{params:Promise.resolve({id:String(app!._id)})});
  expect((await review("active")).status).toBe(422);
  expect((await review("more_information")).status).toBe(200);
  expect(await Notification.findOne({recipientId:driverId,event:"driver_application_access"})).toMatchObject({message:expect.stringContaining("replace the licence"),href:expect.stringContaining("/driver/access?")});
 });
 it("reopens a renewal offline without saving licence credentials to the draft",async()=>{
  asDriver();
  expect((await changeApplication(request({action:"renew",version:0,data:{}}))).status).toBe(200);
  expect((await changeApplication(request({action:"draft",version:1,data:{legalName:"Test driver",dvlaCheckCode:"secret"}}))).status).toBe(200);
  const app=await DriverApplication.findOne({userId:driverId});
  expect(app).toMatchObject({online:false,status:"more_information",draft:{legalName:"Test driver"}});
  expect(app?.draft.dvlaCheckCode).toBeUndefined();
 });
});

describe("transactional dispatch and settlement", () => {
  it("allows only one simultaneous offer and acceptance, with one payout ledger", async () => {
    const offers = await Promise.allSettled([offer(), offer()]);
    expect(
      offers.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const assignment = await Assignment.findOne({ live: true });
    expect(assignment).toBeTruthy();
    const accepts = await Promise.allSettled([
      acceptOffer(String(assignment!._id), driverId),
      acceptOffer(String(assignment!._id), driverId),
    ]);
    expect(
      accepts.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(await Payout.countDocuments({ assignmentId: assignment!._id })).toBe(
      1,
    );
    expect((await Booking.findById(bookingId))?.status).toBe("assigned");
    expect(await Notification.countDocuments({ email: adminInbox, event: "job_assigned" })).toBe(1);
  });
  it("rejects expired insurance and below-margin offers without mutating the job", async () => {
    await DriverApplication.updateOne(
      { userId: driverId },
      { $set: { insuranceExpiresAt: new Date(0) } },
    );
    await expect(offer()).rejects.toThrow("Driver is not approved");
    expect(await Assignment.countDocuments()).toBe(0);
    await DriverApplication.updateOne(
      { userId: driverId },
      { $set: { insuranceExpiresAt: new Date(Date.now() + 365 * 86400_000) } },
    );
    await OperationsPolicy.updateOne(
      {},
      { $set: { minimumMarginMinor: 5000 } },
    );
    await expect(offer()).rejects.toThrow("below the approved margin");
    expect((await Booking.findById(bookingId))?.assignmentId).toBeUndefined();
  });
  it("releases declined offers without deleting their pay history", async () => {
    const assignment = await offer();
    await releaseOffer(
      String(assignment._id),
      "rejected",
      driverId,
      "Unavailable",
    );
    expect((await Booking.findById(bookingId))?.assignmentId).toBeUndefined();
    expect((await Payout.findOne())?.offeredMinor).toBe(4000);
    expect((await Payout.findOne())?.status).toBe("held");
  });
  it("notifies the driver once when staff withdraw an accepted assignment", async () => {
    const assignment = await offer();
    const id = String(assignment._id);
    await acceptOffer(id, driverId);
    await releaseOffer(id, "cancelled", actor.id, "Test reassignment");
    await releaseOffer(id, "cancelled", actor.id, "Retried reassignment");

    const notices = await Notification.find({ event: "assignment_withdrawn" });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      email: "driver@example.test",
      href: "/driver",
      status: "pending",
    });
  });
  it("requires before/after pickup, a facility receipt, independent review and finance approval", async () => {
    const assignment = await offer();
    const id = String(assignment._id);
    await acceptOffer(id, driverId);
    const advance = async (
      status:
        | "en_route"
        | "arrived"
        | "collected"
        | "at_facility"
        | "evidence_submitted",
    ) => {
      const latest = await Assignment.findById(id);
      await advanceJob(id, driverId, status, "Test milestone", latest!.version);
    };
    await advance("en_route");
    await advance("arrived");
    await expect(advance("collected")).rejects.toThrow("before and after");
    const assets = await UploadAsset.create(
      ["before", "after", "receipt"].map((name) => ({
        publicId: `waste-well-placed/test/${name}`,
        ownerId: driverId,
        purpose: "evidence",
        mime: "image/jpeg",
      })),
    );
    await saveEvidence(id, driverId, {
      beforeAssetIds: [String(assets[0]._id)],
      afterAssetIds: [String(assets[1]._id)],
      receiptAssetId: String(assets[2]._id),
      receiptNumber: "TEST-RECEIPT",
      wasteDescription: "Mixed test waste",
      ewcCode: "TEST",
      weightKg: 180,
      deliveredAt: new Date().toISOString(),
    });
    await advance("collected");
    await advance("at_facility");
    await User.create({
      name: "Test evidence reviewer",
      email: "compliance@example.test",
      passwordHash: "not-a-login",
      role: "compliance",
    });
    await advance("evidence_submitted");
    expect(
      await Notification.findOne({
        event: "collection_evidence_ready",
        email: "compliance@example.test",
      }),
    ).toMatchObject({ href: `/admin/jobs/${bookingId}`, status: "pending" });
    const payout = await Payout.findOne();
    expect(
      (
        await settle(
          request({
            action: "approve",
            version: payout!.version,
            note: "Attempt before verification",
          }),
          { params: Promise.resolve({ id: String(payout!._id) }) },
        )
      ).status,
    ).toBe(422);
    const evidence = await Evidence.findOne();
    actor.role = "driver";
    actor.id = driverId;
    expect(
      (
        await verify(
          request({
            action: "verify",
            evidenceId: String(evidence!._id),
            approved: true,
            note: "Cannot approve own evidence",
          }),
          { params: Promise.resolve({ id: bookingId }) },
        )
      ).status,
    ).toBe(403);
    actor.role = "admin";
    actor.id = String((await User.findOne({ role: "admin" }))!._id);
    expect(
      (
        await verify(
          request({
            action: "verify",
            evidenceId: String(evidence!._id),
            approved: true,
            note: "Checked complete test evidence",
          }),
          { params: Promise.resolve({ id: bookingId }) },
        )
      ).status,
    ).toBe(200);
    expect((await Booking.findById(bookingId))?.status).toBe("verified");
    expect(
      (
        await settle(
          request({
            action: "approve",
            version: 0,
            note: "Test settlement approved",
          }),
          { params: Promise.resolve({ id: String(payout!._id) }) },
        )
      ).status,
    ).toBe(200);
    const body = {
      action: "paid",
      version: 1,
      note: "Test transfer completed",
      reference: "TEST-TRANSFER",
    };
    expect(
      (
        await settle(request(body), {
          params: Promise.resolve({ id: String(payout!._id) }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await settle(request(body), {
          params: Promise.resolve({ id: String(payout!._id) }),
        })
      ).status,
    ).toBe(409);
    expect(await Payout.countDocuments()).toBe(1);
    expect((await Booking.findById(bookingId))?.status).toBe("closed");
  });
});

describe("customer photo quotations and privacy", () => {
  it.each(["rejected", "expired"])("notifies a guest when staff mark a photo quote %s", async (status) => {
    const quote = await Quote.create({
      reference: "QUOTE-TEST-CLOSING",
      kind: "photo",
      status: "awaiting_customer",
      customer: { email: "guest@example.test" },
    });
    const result = await priceQuote(
      request({ status, version: 0, note: "Internal staff decision" }),
      { params: Promise.resolve({ id: String(quote._id) }) },
    );

    expect(result.status).toBe(200);
    const notice = await Notification.findOne({ event: `quote_${status}` });
    expect(notice).toMatchObject({ email: "guest@example.test", status: "pending" });
    expect(notice?.message).not.toContain("Internal staff decision");
  });
  it("links three private photos to one quote, prices it and creates only one booking on acceptance", async () => {
    const customer = await User.findOne({ role: "customer" });
    const staffId = actor.id;
    actor.id = String(customer!._id);
    actor.role = "customer";
    actor.email = customer!.email;
    const photos = await UploadAsset.create(
      [1, 2, 3].map((index) => ({
        publicId: `waste-well-placed/quote/test-${index}`,
        ownerId: customer!._id,
        purpose: "quote",
      })),
    );
    const response = await submitQuote(
      request({
        kind: "photo",
        name: "Test customer",
        email: customer!.email,
        phone: "+447123456789",
        type: "home",
        notes: "Three test images of mixed waste",
        photos: photos.map((asset) => ({
          publicId: asset.publicId,
          secureUrl: `/api/assets/${asset._id}`,
        })),
        consent: true,
      }),
    );
    expect(response.status).toBe(201);
    const result = await response.json();
    const quote = await Quote.findOne({ reference: result.reference });
    expect(quote!.photos).toHaveLength(3);
    expect(await UploadAsset.countDocuments({ quoteId: quote!._id })).toBe(3);
    actor.id = staffId;
    actor.role = "admin";
    const priced = await priceQuote(
      request({
        status: "awaiting_customer",
        version: 0,
        priceMinor: 10000,
        vatMinor: 2000,
        validUntil: new Date(Date.now() + 86400_000).toISOString(),
        lineItems: [{ description: "Collection", qty: 1, unitMinor: 10000 }],
        note: "Reviewed all three test photographs",
      }),
      { params: Promise.resolve({ id: String(quote!._id) }) },
    );
    expect(priced.status).toBe(200);
    const issued = await Notification.findOne({ event: "quote_issued" });
    const token = new URL(
      issued!.href!,
      "https://example.test",
    ).searchParams.get("token");
    actor.id = String(customer!._id);
    actor.role = "customer";
    actor.email = customer!.email;
    const zone = await Zone.create({
      name: "Test postcode zone",
      prefixes: ["SW1A"],
      active: true,
    });
    const slot = await Slot.create({
      zoneId: zone._id,
      start: new Date(Date.now() + 3600_000),
      capacity: 3,
      reservedCount: 1,
    });
    const hold = await Hold.create({
      slotId: slot._id,
      userId: customer!._id,
      expiresAt: new Date(Date.now() + 900_000),
    });
    const body = {
      action: "accept",
      version: 1,
      address: {
        line1: "Test street address",
        city: "London",
        postcode: "SW1A 1AA",
      },
      slotId: String(slot._id),
      holdId: String(hold._id),
    };
    const acceptanceRequest = () =>
      new Request(
        `https://example.test/api/quotes/${quote!._id}?token=${token}`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://example.test",
          },
          body: JSON.stringify(body),
        },
      );
    const decisions = await Promise.all([
      decideQuote(acceptanceRequest(), {
        params: Promise.resolve({ id: String(quote!._id) }),
      }),
      decideQuote(acceptanceRequest(), {
        params: Promise.resolve({ id: String(quote!._id) }),
      }),
    ]);
    expect(decisions.map((decision) => decision.status).sort()).toEqual([
      201, 409,
    ]);
    expect(await Booking.countDocuments({ quoteId: quote!._id })).toBe(1);
    const booking = await Booking.findOne({ quoteId: quote!._id });
    expect(booking!.paymentStatus).toBe("pending");
    expect(booking!.price!.totalMinor).toBe(12000);
  });
  it("denies another customer access to private photos, and finance access to driver identity", async () => {
    const asset = await UploadAsset.create({
      publicId: "waste-well-placed/test/identity",
      ownerId: driverId,
      purpose: "driver_document",
    });
    actor.role = "finance";
    expect(
      (
        await privateAsset(new Request("https://example.test/api/assets"), {
          params: Promise.resolve({ id: String(asset._id) }),
        })
      ).status,
    ).toBe(403);
    actor.role = "customer";
    expect(
      (
        await privateAsset(new Request("https://example.test/api/assets"), {
          params: Promise.resolve({ id: String(asset._id) }),
        })
      ).status,
    ).toBe(403);
  });
  it("prevents human activation of underage and over-six-point applicants", async () => {
    const application = await DriverApplication.findOne({ userId: driverId });
    await DriverApplication.updateOne(
      { _id: application!._id },
      {
        $set: {
          status: "submitted",
          dateOfBirth: new Date(Date.now() - 18 * 365 * 86400_000),
        },
      },
    );
    const body = {
      status: "active",
      version: 0,
      note: "Test attempted activation",
      checks: {
        identity: true,
        licence: true,
        insurance: true,
        carrier: true,
        vehicle: true,
        contract: true,
      },
    };
    expect(
      (
        await reviewDriver(request(body), {
          params: Promise.resolve({ id: String(application!._id) }),
        })
      ).status,
    ).toBe(422);
    await DriverApplication.updateOne(
      { _id: application!._id },
      { $set: { dateOfBirth: new Date("1990-01-01"), points: 7 } },
    );
    expect(
      (
        await reviewDriver(request(body), {
          params: Promise.resolve({ id: String(application!._id) }),
        })
      ).status,
    ).toBe(422);
    expect((await DriverApplication.findById(application!._id))!.status).toBe(
      "submitted",
    );
  });
});

describe("Owner policy defaults", () => {
  it("allows a temporary phone in a draft but blocks publication",async()=>{
    actor.role="superadmin";
    const draft={...companyDraft,phone:"020 7946 0123",vatNumber:"",vatRegistered:false,vatRate:0.2,pricesIncludeVat:false,approved:false};
    expect((await saveCompanySettings(request(draft))).status).toBe(200);
    expect((await saveCompanySettings(request({...draft,approved:true}))).status).toBe(422);
    expect((await CompanyProfile.findOne({key:"company"}))?.approved).toBe(false);
  });
  it("returns the approved version and preserves owner edits",async()=>{
    actor.role="superadmin";
    const policy={minAge:24,maxPoints:3,minimumMarginMinor:1550,driverPayMode:"percentage",driverRateBps:3500,note:"Owner review of driver eligibility and margin."};
    const result=await saveOwnerPolicy(request(policy));
    expect(result.status).toBe(200);
    const {version}=await result.json();
    expect(version).toBe(2);
    const read=await operationsQueue(new Request("https://example.test/api/operations?view=policy&summary=0"));
    expect((await read.json()).rows[0]).toMatchObject({...policy,approved:true,version});
  });
});

describe("Admin submissions and payment refresh", () => {
  async function queue(view = "jobs") {
    const result = await operationsQueue(new Request(`https://example.test/api/operations?view=${view}`));
    expect(result.status).toBe(200);
    return (await result.json()).rows;
  }
  const csv = (query:string) => downloadReport(new Request("https://example.test/api/admin/reports?report="+query));
  it("exports every matching quote across pages using UK dates and safe CSV fields",async()=>{
    await Quote.insertMany(Array.from({length:12},(_,i)=>({reference:'=TEST,"'+i+'"',status:"accepted",totalMinor:12345,createdAt:new Date("2026-06-30T23:30:00Z")})));
    await Quote.create({reference:"OTHER",createdAt:new Date("2026-06-30T23:30:00Z")});
    await Quote.create({reference:"TEST-EARLY",createdAt:new Date("2026-06-30T19:30:00Z")});
    const report=await activityReport("quotes",{from:"2026-07-01",to:"2026-07-01"},"test",0);
    expect(report.count).toBe(12);
    expect(report.rows).toHaveLength(10);
    expect(report.points[0].count).toBe(12);
    const response=await csv("quotes&from=2026-07-01&to=2026-07-01&q=test&page=2");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    const body=await response.text();
    expect(body.trim().split("\r\n")).toHaveLength(13);
    expect(body).toContain(`"'=TEST,""0"""`);
    expect(body).toContain("123.45");
    expect(body).not.toMatch(/OTHER|EARLY/);
  });
  it("reports jobs, payments and drivers without private driver documents or drafts",async()=>{
    await DriverApplication.create({userId:actor.id,status:"draft",legalName:"Unfinished"});
    await Assignment.create({driverId,bookingId,facilityId,offerMinor:1500,status:"accepted"});
    expect(await (await csv("jobs")).text()).toContain("confirmed");
    expect(await (await csv("payments")).text()).toContain("120.00");
    const applicants=await (await csv("drivers")).text();
    expect(applicants).toContain("Test driver");
    expect(applicants).not.toMatch(/Unfinished|1990-01-01/);
    const assignments=await (await csv("assignments&q=Test%20driver")).text();
    expect(assignments).toContain("TEST-");
    expect(assignments).toContain("Test driver");
    expect((await csv("jobs&from=2026-02-31")).status).toBe(422);
    actor.role="dispatcher";
    expect((await csv("drivers")).status).toBe(403);
    expect((await csv("payments")).status).toBe(403);
    actor.role="finance";
    expect((await csv("assignments")).status).toBe(403);
    expect((await csv("quotes")).status).toBe(403);
  });
  it("reports received payments once, including refunds and UK dates", async () => {
    await Booking.updateOne({_id:bookingId},{paidMinor:10000,refundsMinor:1500,chargebackMinor:500,kind:"load"});
    const verifiedAt=new Date("2026-06-30T23:30:00Z");
    await Payment.create({bookingId,verifiedAt,amountMinor:10000,status:"paid",providerRef:"first"});
    await Payment.create({bookingId,verifiedAt,amountMinor:10000,status:"paid",providerRef:"duplicate"});
    await Booking.create({userId:actor.id,reference:"UNPAID",idempotencyKey:"u",paymentStatus:"pending",price:{totalMinor:45000}});
    await Booking.create({userId:actor.id,reference:"RETURNED",idempotencyKey:"r",paymentStatus:"refunded",paidMinor:4000,refundsMinor:4000,createdAt:new Date("2026-06-15")});
    const report=await paymentReport({from:"2026-07-01",to:"2026-07-03"},"",0);
    expect(report).toMatchObject({paid:10000,refunds:1500,disputed:500,count:1,estimated:0});
    expect(report.points.map(p=>p.paid)).toEqual([10000,0,0]);
    expect(report.statuses).toEqual([{_id:"confirmed",paid:10000,count:1}]);
    expect(await paymentSnapshot()).toMatchObject({paid:14000,refunds:5500,count:2,estimated:1});
    expect(await paymentReport({},"RETURNED",0)).toMatchObject({paid:4000,refunds:4000,count:1});
  });
  it("keeps the overview payment report restricted to finance roles", async () => {
    const load = async () => (await operationsQueue(new Request("https://example.test/api/operations?view=jobs&summary=1"))).json();
    expect((await load()).payments).toMatchObject({paid:12000,count:1});
    actor.role="dispatcher";
    expect((await load()).payments).toBeUndefined();
  });
  it("keeps Completed available alongside statuses used by matching jobs", async () => {
    await Booking.create({reference:"UNPAID", userId:actor.id, status:"pending_payment"});
    const result = await operationsQueue(new Request("https://example.test/api/operations?view=jobs&status=pending_payment"));
    const {statuses, rows} = await result.json();
    expect(statuses).toEqual(["pending_payment","confirmed","completed"]);
    const scoped = await operationsQueue(new Request("https://example.test/api/operations?view=jobs&q=UNPAID&status=reviewing"));
    expect(await scoped.json()).toMatchObject({statuses:["pending_payment","completed"],selectedStatus:"",count:1});
    expect(rows.map((row: {reference:string}) => row.reference)).toEqual(["UNPAID"]);
  });
  it("filters completed jobs even when there are initially no matches", async () => {
    const completed = async () => (await operationsQueue(new Request("https://example.test/api/operations?view=jobs&status=completed"))).json();
    expect(await completed()).toMatchObject({selectedStatus:"completed",count:0,rows:[]});
    await Booking.create({reference:"DONE", userId:actor.id, status:"completed"});
    expect(await completed()).toMatchObject({selectedStatus:"completed",count:1,rows:[{reference:"DONE"}]});
  });
  it("filters jobs by each payment state independently of collection status", async () => {
    const states = ["pending", "paid", "failed"];
    const list = async (view:string,state:string) => {
      const response = await operationsQueue(new Request("https://example.test/api/operations?view="+view+"&summary=0&status=payment:"+state));
      expect(response.status).toBe(200);
      return response.json();
    };
    for (const paymentStatus of states) {
      await Booking.updateOne({_id:bookingId},{paymentStatus});
      const result = await list("jobs",paymentStatus);
      expect(result).toMatchObject({paymentStatuses:states,selectedStatus:"payment:"+paymentStatus,count:1,breakdown:{confirmed:1}});
      expect(result.rows[0]).toMatchObject({paymentStatus,status:"confirmed"});
    }
    expect(await list("jobs","paid")).toMatchObject({count:0,rows:[]});
    for (const removed of ["deposit_paid", "part_paid", "refunded"]) {
      expect(await list("jobs", removed)).toMatchObject({paymentStatuses: states, selectedStatus: ""});
    }
    expect(await list("quotes","paid")).toMatchObject({paymentStatuses:[],selectedStatus:""});
  });
  it("searches every page before applying a stable ten-row limit", async () => {
    await Quote.insertMany(Array.from({length: 105}, (_, i) => ({
      reference: "PAGE-" + i,
      customer: { name: i ? "Customer" : "A. Smith", phone: "07700 900123" },
      address: { postcode: "SW1A 1AA" },
      status: "new",
      createdAt: new Date(1700000000000 + i),
    })));
    const list = async (query: string) => {
      const response = await operationsQueue(new Request("https://example.test/api/operations?view=quotes&summary=0&" + query));
      expect(response.status).toBe(200);
      return response.json();
    };
    const first = await list("q=page-&status=new");
    expect(first.count).toBe(105);
    expect(first.statuses).toEqual(["new"]);
    expect(first.breakdown).toEqual({ new: 105 });
    expect((await list("q=a.+SMITH")).breakdown).toEqual({ new: 1 });
    expect(first.rows).toHaveLength(10);
    expect(first.rows[0].reference).toBe("PAGE-104");
    expect((await list("q=page-&page=2")).rows[0].reference).toBe("PAGE-94");
    expect((await list("page=11")).rows).toHaveLength(5);
    expect((await list("q=a.+SMITH")).rows[0].reference).toBe("PAGE-0");
    expect((await list("q=a.+SMITH&status=expired")).count).toBe(0);
    expect((await list("q=.%2A")).count).toBe(0);
    expect((await list("q=sw1a1aa")).count).toBe(105);
    expect((await list("q=14/11/2023")).count).toBe(105);
    expect((await list("q=07700900123")).count).toBe(105);
  });

  it("matches displayed service labels across price pages", async () => {
    const list = async (query: string) => {
      const response = await adminCollections(new Request("https://example.test/api/admin/collections?name=tariffs&" + query));
      expect(response.status).toBe(200);
      return response.json();
    };
    expect((await list("page=1")).rows).toHaveLength(10);
    expect((await list("page=2")).rows.length).toBeGreaterThan(0);
    expect((await list("q=RUBBISH+clearance")).count).toBe(5);
    expect(await list("q=Handling+extras")).toMatchObject({count:3,breakdown:{true:3}});
  });

  it("shows the newest submission first, even if collection is later", async () => {
    await Booking.create({
      reference: "OLD",
      userId: actor.id,
      scheduledAt: new Date(Date.now() - 3600_000),
      createdAt: new Date(Date.now() - 86400_000),
    });
    expect((await queue())[0]._id).toBe(bookingId);
    await Quote.create({ reference: "OLDER", createdAt: new Date(0) });
    await Quote.create({ reference: "NEWER" });
    expect((await queue("quotes"))[0].reference).toBe("NEWER");
  });
  async function pending() {
    await Booking.updateOne({ _id: bookingId }, { paymentStatus: "pending", status: "pending_payment" });
    await Payment.create({ bookingId, providerRef: "cs_stored", amountMinor: 12000 });
    return {
      id: "cs_stored", metadata: { bookingId }, currency: "gbp", amount_total: 12000,
      payment_status: "paid",
      payment_intent: { id: "pi_stored", latest_charge: { amount_refunded: 0, disputed: false } },
    };
  }
  it("allows the owner to update pending contact details only while reserved", async () => {
    await pending();
    const update = (extra = {}) => updatePending(
      request({ name:"Saved Contact", phone:"07123456789", notes:"Use side gate", ...extra }),
      {params:Promise.resolve({id:bookingId})}
    );
    expect((await update()).status).toBe(409);
    actor.id = String((await Booking.findById(bookingId))!.userId);
    actor.role = "customer";
    expect((await update({price:{totalMinor:1}})).status).toBe(422);
    expect((await update({phone:"+12133734253"})).status).toBe(422);
    expect((await update()).status).toBe(200);
    expect(await Booking.findById(bookingId)).toMatchObject({
      contact:{name:"Saved Contact"},address:{notes:"Use side gate"},price:{totalMinor:12000}
    });
    await Booking.updateOne({_id:bookingId},{checkoutExpiresAt:new Date(0)});
    expect((await update()).status).toBe(409);
  });
  it("resumes only the owner's matching open checkout in the final 30 minutes", async () => {
    const checkout = await pending();
    const open = {
      ...checkout, payment_status: "unpaid", status: "open",
      expires_at: Math.floor(Date.now() / 1000) + 600,
      url: "https://checkout.stripe.com/test",
    };
    const row = await Booking.findByIdAndUpdate(bookingId, { checkoutExpiresAt: new Date(Date.now() + 600_000) });
    const resume = () => startCheckout(request({bookingId}));
    actor.role = "customer";
    expect((await resume()).status).toBe(404);
    expect(provider.retrieve).not.toHaveBeenCalled();
    actor.id = String(row!.userId);
    provider.retrieve.mockResolvedValueOnce(open);
    expect(await (await resume()).json()).toEqual({url: open.url});
    expect(provider.retrieve).toHaveBeenCalledWith("cs_stored");
    for (const change of [{amount_total: 1},{status:"expired"},{metadata:{bookingId:"other"}},{status:"complete"}]) {
      provider.retrieve.mockResolvedValueOnce({...open,...change});
      expect((await resume()).status).toBe(409);
    }
    provider.retrieve.mockResolvedValueOnce(checkout);
    expect(await (await resume()).json()).toEqual({confirmReference:row!.reference});
    await Booking.updateOne({_id:bookingId},{slotReleasedAt:new Date()});
    expect((await resume()).status).toBe(409);
    expect(provider.checkout).not.toHaveBeenCalled();
    expect(await Payment.countDocuments({bookingId})).toBe(1);
  });
  it("recovers missed checkout events for staff and handles a webhook replay once", async () => {
    const checkout = await pending();
    provider.retrieve.mockResolvedValue(checkout);
    expect((await verifyCheckout(request({ bookingId }))).status).toBe(200);
    expect(provider.retrieve).toHaveBeenCalledWith("cs_stored", expect.anything());
    expect((await queue())[0]).toMatchObject({ paymentStatus: "paid", status: "confirmed", paidMinor: 12000 });
    provider.event = { type: "checkout.session.completed", id: "evt_retry", data: { object: checkout } };
    expect((await webhook(new Request("https://example.test/api/payments/webhook", {
      method: "POST", headers: { "stripe-signature": "test" }, body: "synthetic",
    }))).status).toBe(200);
    expect(await Audit.countDocuments({ action: "payment.verified" })).toBe(1);
    expect(await Notification.countDocuments({ event: "booking_confirmed" })).toBe(1);
    expect(await Payment.findOne({ bookingId })).toMatchObject({ providerIntentId: "pi_stored", status: "paid" });
  });
  it("restricts customer verification to their own stored checkout", async () => {
    const checkout = await pending();
    actor.role = "customer";
    expect((await verifyCheckout(request({ bookingId }))).status).toBe(404);
    expect(provider.retrieve).not.toHaveBeenCalled();
    actor.id = String((await Booking.findById(bookingId))!.userId);
    provider.retrieve.mockResolvedValue(checkout);
    expect((await verifyCheckout(request({ bookingId }))).status).toBe(200);
    expect((await Booking.findById(bookingId))?.paymentStatus).toBe("paid");
  });
  it("does not confirm unmatched, unpaid, disputed or refunded sessions", async () => {
    const checkout = await pending();
    for (const change of [
      { id: "cs_other" }, { metadata: { bookingId: "wrong" } }, { currency: "usd" },
      { amount_total: 100 }, { payment_intent: { latest_charge: { disputed: true } } },
      { payment_intent: { latest_charge: { amount_refunded: 1 } } },
    ]) {
      provider.retrieve.mockResolvedValueOnce({ ...checkout, ...change });
      expect((await verifyCheckout(request({ bookingId }))).status).toBe(409);
    }
    provider.retrieve.mockResolvedValueOnce({ ...checkout, payment_status: "unpaid" });
    expect((await verifyCheckout(request({ bookingId }))).status).toBe(200);
    expect((await Booking.findById(bookingId))?.paymentStatus).toBe("pending");
    expect(await Audit.countDocuments({ action: "payment.verified" })).toBe(0);
  });
});

describe("Stripe event idempotency", () => {
  it("confirms payment once, queues one confirmation and never creates a payout from payment alone", async () => {
    await Booking.updateOne(
      { _id: bookingId },
      { $set: { paymentStatus: "pending", status: "pending_payment" } },
    );
    await Payment.create({
      bookingId,
      providerRef: "cs_test_confirm",
      amountMinor: 12000,
      status: "pending",
    });
    provider.event = {
      id: "evt_test_confirm",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_confirm",
          payment_status: "paid",
          amount_total: 12000,
          currency: "gbp",
          payment_intent: "pi_test_confirm",
          metadata: { bookingId },
        },
      },
    };
    const req = () =>
      new Request("https://example.test/api/payments/webhook", {
        method: "POST",
        headers: { "stripe-signature": "synthetic-provider-signature" },
        body: "synthetic",
      });
    const results = await Promise.all([webhook(req()), webhook(req())]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect((await Booking.findById(bookingId))?.paymentStatus).toBe("paid");
    expect(
      await Audit.countDocuments({
        action: "payment.verified",
        entityId: bookingId,
      }),
    ).toBe(1);
    expect(
      await Notification.countDocuments({ event: "booking_confirmed" }),
    ).toBe(1);
    expect(await Notification.countDocuments({ email: adminInbox, event: "paid_unassigned" })).toBe(1);
    expect(await Payout.countDocuments()).toBe(0);
    provider.event = {
      id: "evt_test_refund",
      type: "charge.refunded",
      data: {
        object: {
          payment_intent: "pi_test_confirm",
          amount_refunded: 12000,
          refunded: true,
        },
      },
    };
    expect((await webhook(req())).status).toBe(200);
    expect((await webhook(req())).status).toBe(200);
    expect((await Booking.findById(bookingId))?.refundsMinor).toBe(12000);
    expect(await Audit.countDocuments({ action: "payment.refunded" })).toBe(1);
    expect(await Notification.countDocuments({ email: adminInbox, event: "payment_refunded" })).toBe(1);
  });
});

describe("UK-wide collection booking", () => {
  it("creates Sunday windows once beyond the seed range and respects closures", async () => {
    const sunday = new Date(Date.now() + 28 * 86400_000);
    sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
    const date = sunday.toISOString().slice(0, 10);
    const lookup = async () => {
      const response = await availableSlots(
        new Request(`https://example.test/api/slots?postcode=M1%201AE&date=${date}`),
      );
      expect(response.status).toBe(200);
      return (await response.json()).slots;
    };
    const slots = await lookup();
    expect(slots).toHaveLength(4);
    expect(await lookup()).toEqual(slots);
    const ids = slots.map((slot: { id: string }) => slot.id);
    await Slot.updateMany({ _id: { $in: ids } }, { active: false });
    await Slot.updateOne({ _id: ids[0] }, { active: true, capacity: 1 });
    expect((await reserveSlot(request({ slotId: ids[0] }))).status).toBe(201);
    expect(await lookup()).toEqual([]);
  });

  it("creates a global slot and quotes/books outside any configured area without bypassing capacity", async () => {
    expect(await Zone.countDocuments()).toBe(0);
    const start = new Date(Date.now() + 2 * 86400_000);
    const created = await createAdminRecord(
      request({
        name: "slots",
        record: {
          start: start.toISOString(),
          end: new Date(start.getTime() + 3600_000).toISOString(),
          capacity: 1,
          active: true,
        },
      }),
    );
    expect(created.status).toBe(201);
    const slotId = (await created.json()).id;
    for (const postcode of ["SW1A 1AA", "M1 1AE", "EH1 1YZ", "BT1 5GS"]) {
      const result = await availableSlots(
        new Request(
          `https://example.test/api/slots?postcode=${encodeURIComponent(postcode)}&date=${start.toISOString().slice(0, 10)}`,
        ),
      );
      expect(
        (await result.json()).slots.map((slot: { id: string }) => slot.id),
      ).toContain(slotId);
    }
    const customer = await User.findOne({ role: "customer" });
    actor.id = String(customer!._id);
    actor.role = "customer";
    const estimate = await estimateQuote(
      request({ kind: "load", loadKey: "mini", postcode: "M1 1AE" }),
    );
    expect(estimate.status).toBe(200);
    const held = await reserveSlot(request({ slotId }));
    expect(held.status).toBe(201);
    const holdId = (await held.json()).holdId;
    const booking = await createBooking(
      request({
        kind: "load",
        loadKey: "mini",
        postcode: "M1 1AE",
        address: {
          line1: "10 Example Street",
          city: "Manchester",
          postcode: "M1 1AE",
        },
        slotId,
        holdId,
        idempotencyKey: crypto.randomUUID(),
      }),
    );
    expect(booking.status).toBe(201);
    const { bookingId: newJobId } = await booking.json();
    expect(await Notification.findOne({ email: adminInbox, event: "booking_created" })).toMatchObject({
      href: `/admin/jobs/${newJobId}`,
    });
    expect((await reserveSlot(request({ slotId }))).status).toBe(409);
  });
});

describe("specialist load checkout", () => {
  it.each([
    ["construction-half", "construction", 26900, 350, 6.116],
    ["garden-full", "garden", 44900, 900, 12.233],
  ])(
    "preserves %s classification and server pricing",
    async (loadKey, wasteType, subtotal, weight, volume) => {
      const customer = await User.findOne({ role: "customer" });
      actor.id = String(customer!._id);
      actor.role = "customer";
      const zone = await Zone.create({
        name: "Specialist test zone",
        prefixes: ["SW1A"],
        active: true,
      });
      const slot = await Slot.create({
        zoneId: zone._id,
        start: new Date(Date.now() + 3600_000),
        capacity: 3,
        reservedCount: 1,
      });
      const hold = await Hold.create({
        slotId: slot._id,
        userId: customer!._id,
        expiresAt: new Date(Date.now() + 900_000),
      });
      const response = await createBooking(
        request({
          kind: "load",
          postcode: "SW1A 1AA",
          loadKey,
          address: {
            line1: "10 Test Street",
            city: "London",
            postcode: "SW1A 1AA",
          },
          slotId: String(slot._id),
          holdId: String(hold._id),
          idempotencyKey: crypto.randomUUID(),
        }),
      );
      expect(response.status).toBe(201);
      const result = await response.json();
      const saved = await Booking.findById(result.bookingId);
      expect(saved).toMatchObject({
        loadKey,
        wasteType,
        expectedWeightKg: weight,
        expectedVolumeM3: volume,
      });
      expect(saved?.price?.subtotalMinor).toBe(subtotal);
      expect((await Hold.findById(hold._id))?.status).toBe("consumed");
    },
  );
});

describe("passwordless driver applications and approval access", () => {
  const start = {
    name: "New applicant",
    email: "new-driver@example.test",
    phone: "07123456789",
    basedIn: "London",
    postcode: "E1 6AN",
    hasFullUkLicence: true,
    ownsVan: false,
  };
  const reviewChecks = {
    identity: true,
    licence: true,
    insurance: true,
    carrier: true,
    vehicle: true,
    contract: true,
  };
  async function approvePendingDriver() {
    await UploadAsset.create(Array.from({length:8},(_,index)=>({_id:String(index+1).repeat(24),publicId:"driver/"+index,ownerId:driverId,purpose:"driver_document"})));
    await User.updateOne(
      { _id: driverId },
      { $set: { driverPasswordPending: true } },
    );
    const app = await DriverApplication.findOne({ userId: driverId });
    await DriverApplication.updateOne(
      { _id: app!._id },
      {
        $set: {
          status: "submitted",
          hasFullUkLicence: true, vehicleTaxConfirmed:true,vehicleRegistration:"TEST123",
          documents: [
            "identity",
            "licence",
            "insurance",
            "carrier",
            "vehicle_front",
            "vehicle_side",
            "vehicle_load",
            "mot",
          ].map((kind, index) => ({
            kind,
            assetId: String(index + 1).repeat(24),
          })),
        },
      },
    );
    const result = await reviewDriver(
      request({
        status: "active",
        version: 0,
        note: "All original evidence reviewed",
        checks: reviewChecks,
      }),
      { params: Promise.resolve({ id: String(app!._id) }) },
    );
    expect(result.status).toBe(200);
    const email = await Notification.findOne({
      event: "driver_password_setup",
      recipientId: driverId,
    });
    expect(email).toBeTruthy();
    return new URL(email!.href!, "https://example.test").searchParams.get(
      "token",
    )!;
  }
  it("starts without a password, saves eligibility/location, and sends a single-use application link", async () => {
    createdSession.mockClear();
    const response = await registerDriver(
      request({ ...start, password: "BrowserPasswordIsIgnored" }),
    );
    expect(response.status).toBe(201);
    const user = await User.findOne({ email: start.email });
    expect(user?.driverPasswordPending).toBe(true);
    expect(
      await bcrypt.compare("BrowserPasswordIsIgnored", user!.passwordHash),
    ).toBe(false);
    const app = await DriverApplication.findOne({ userId: user!._id });
    expect(app).toMatchObject({
      hasFullUkLicence: true,
      ownsVan: false,
      basedIn: "London",
    });
    const email = await Notification.findOne({
      recipientId: user!._id,
      event: "driver_application_access",
    });
    const token = new URL(
      email!.href!,
      "https://example.test",
    ).searchParams.get("token")!;
    expect(user?.driverAccessTokenHash).toBeUndefined();
    expect(
      (await driverAccess(request({ token, purpose: "application" }))).status,
    ).toBe(200);
    expect(
      (await driverAccess(request({ token, purpose: "application" }))).status,
    ).toBe(422);
    expect(createdSession).toHaveBeenLastCalledWith({
      id: String(user!._id),
      role: "driver",
      applicationOnly: true,
    });
  });
  it("rejects applicants without a full UK licence on the server", async () => {
    expect(
      (await registerDriver(request({ ...start, hasFullUkLicence: false })))
        .status,
    ).toBe(422);
    expect(await User.exists({ email: start.email })).toBeNull();
  });
  it("queues password setup only after approval and consumes the token atomically", async () => {
    const token = await approvePendingDriver();
    const pending = await User.findById(driverId).select(
      "+driverAccessTokenHash",
    );
    expect(pending!.driverAccessTokenHash).toBe(hashToken(token));
    const body = {
      token,
      purpose: "password_setup",
      password: "NewApprovedPassword123!",
    };
    const results = await Promise.all([
      driverAccess(request(body)),
      driverAccess(request(body)),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 422]);
    const saved = await User.findById(driverId).select(
      "+driverAccessTokenHash",
    );
    expect(saved!.driverPasswordPending).toBe(false);
    expect(saved!.driverAccessTokenHash).toBeUndefined();
    expect(await bcrypt.compare(body.password, saved!.passwordHash)).toBe(true);
    expect(createdSession).toHaveBeenLastCalledWith({
      id: driverId,
      role: "driver",
      applicationOnly: false,
    });
  });
  it("refuses expired setup links and links revoked by suspension", async () => {
    const token = await approvePendingDriver();
    await User.updateOne(
      { _id: driverId },
      { $set: { driverAccessExpiresAt: new Date(Date.now() - 1000) } },
    );
    const body = {
      token,
      purpose: "password_setup",
      password: "NewApprovedPassword123!",
    };
    expect((await driverAccess(request(body))).status).toBe(422);
    await User.updateOne(
      { _id: driverId },
      { $set: { driverAccessExpiresAt: new Date(Date.now() + 3600_000) } },
    );
    await DriverApplication.updateOne(
      { userId: driverId },
      { $set: { status: "suspended" } },
    );
    expect((await driverAccess(request(body))).status).toBe(422);
    expect((await User.findById(driverId))!.driverPasswordPending).toBe(true);
  });
  it("returns the same public response for unknown and pending application email addresses", async () => {
    await registerDriver(request(start));
    const known = await requestDriverAccess(request({ email: start.email }));
    const unknown = await requestDriverAccess(
      request({ email: "not-registered@example.test" }),
    );
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(await known.json()).toEqual(await unknown.json());
  });
});

describe("audit regression fixes", () => {
  async function owner() {
    const user = await User.findOne({ email: "customer@example.test" });
    actor.id = String(user!._id);
    actor.role = "customer";
    return user!;
  }
  async function staff() {
    const user = await User.findOne({ role: "admin" });
    actor.id = String(user!._id);
    actor.role = "admin";
    return user!;
  }
  async function reservation() {
    const user = await owner();
    const zone = await Zone.create({
      name: "Audit zone",
      prefixes: ["SW1A"],
      active: true,
    });
    const slot = await Slot.create({
      zoneId: zone._id,
      start: new Date(Date.now() + 3600_000),
      end: new Date(Date.now() + 7200_000),
      capacity: 1,
      reservedCount: 1,
    });
    const hold = await Hold.create({
      userId: user._id,
      slotId: slot._id,
      expiresAt: new Date(Date.now() + 900_000),
    });
    return { user, zone, slot, hold };
  }
  it("uses edited catalog and load prices, and refuses disabled items", async () => {
    await Catalog.create({
      key: "chair",
      title: "Updated chair",
      category: "Furniture",
      priceMinor: 12345,
      active: true,
    });
    const data = {
      kind: "items" as const,
      postcode: "SW1A 1AA",
      items: [{ key: "chair", qty: 1 }],
      stairs: false,
      longCarry: false,
      specialHandling: false,
    };
    expect((await quotePrice(data)).subtotalMinor).toBe(12345);
    await Catalog.updateOne({ key: "chair" }, { $set: { active: false } });
    await expect(quotePrice(data)).rejects.toThrow("Unknown item");
    await Tariff.create({
      key: "garden-full",
      title: "Garden full load",
      priceMinor: 49900,
    });
    expect(
      (
        await quotePrice({
          kind: "load",
          postcode: "SW1A 1AA",
          loadKey: "garden-full",
          stairs: false,
          longCarry: false,
          specialHandling: false,
        })
      ).subtotalMinor,
    ).toBe(49900);
  });
  it("uses owner-approved VAT treatment instead of an assumed tax status", async () => {
    await CompanyProfile.create({
      key: "company",
      approved: true,
      vatRegistered: false,
    });
    expect(
      (
        await quotePrice({
          kind: "load",
          postcode: "SW1A 1AA",
          loadKey: "mini",
          stairs: false,
          longCarry: false,
          specialHandling: false,
        })
      ).vatMinor,
    ).toBe(0);
  });
  it("recovers capacity after an old TTL index removed the expired hold", async () => {
    const { slot, hold } = await reservation();
    await Hold.deleteOne({ _id: hold._id });
    await releaseExpiredHolds();
    expect((await Slot.findById(slot._id))!.reservedCount).toBe(0);
  });
  it("allows only one concurrent reservation of the final slot", async () => {
    const { slot, hold } = await reservation();
    await Hold.deleteOne({ _id: hold._id });
    await Slot.updateOne({ _id: slot._id }, { $set: { reservedCount: 0 } });
    const responses = await Promise.all([
      reserveSlot(request({ slotId: String(slot._id) })),
      reserveSlot(request({ slotId: String(slot._id) })),
    ]);
    expect(responses.map((row) => row.status).sort()).toEqual([201, 409]);
    expect(await Hold.countDocuments({ status: "active" })).toBe(1);
    expect((await Slot.findById(slot._id))!.reservedCount).toBe(1);
  });
  it("rejects reuse of a checkout key for a different order", async () => {
    const { slot, hold } = await reservation();
    const data = {
      kind: "load",
      postcode: "SW1A 1AA",
      loadKey: "mini",
      address: {
        line1: "10 Test Street",
        city: "London",
        postcode: "SW1A 1AA",
      },
      slotId: String(slot._id),
      holdId: String(hold._id),
      idempotencyKey: crypto.randomUUID(),
    };
    expect((await createBooking(request(data))).status).toBe(201);
    expect((await createBooking(request(data))).status).toBe(200);
    expect(
      (await createBooking(request({ ...data, loadKey: "xl" }))).status,
    ).toBe(409);
  });
  it("expires unpaid bookings and holds late payments for staff review without overselling", async () => {
    const { slot, hold } = await reservation();
    await Hold.updateOne({ _id: hold._id }, { $set: { status: "consumed" } });
    await Booking.updateOne(
      { _id: bookingId },
      {
        $set: {
          slotId: slot._id,
          holdId: hold._id,
          status: "pending_payment",
          paymentStatus: "pending",
          checkoutExpiresAt: new Date(Date.now() - 1000),
        },
      },
    );
    await Payment.create({
      bookingId,
      providerRef: "cs_late_test",
      amountMinor: 12000,
      status: "pending",
    });
    await releaseExpiredHolds();
    expect((await Booking.findById(bookingId))!.status).toBe("expired");
    expect((await Slot.findById(slot._id))!.reservedCount).toBe(0);
    provider.event = {
      id: "evt_late_test",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_late_test",
          metadata: { bookingId },
          payment_status: "paid",
          currency: "gbp",
          amount_total: 12000,
          payment_intent: "pi_late_test",
        },
      },
    };
    const response = await webhook(
      new Request("https://example.test/api/payments/webhook", {
        method: "POST",
        headers: { "stripe-signature": "test" },
        body: "signed test event",
      }),
    );
    expect(response.status).toBe(200);
    expect((await Booking.findById(bookingId))!.status).toBe("payment_review");
    expect((await Slot.findById(slot._id))!.reservedCount).toBe(0);
  });
  it("makes cancellation a staff-reviewed action and releases capacity exactly once", async () => {
    const { slot, hold } = await reservation();
    await Hold.deleteOne({ _id: hold._id });
    await Booking.updateOne({ _id: bookingId }, { $set: { slotId: slot._id } });
    expect(
      (
        await requestChange(
          request({ kind: "cancel", reason: "Plans changed, please review" }),
          { params: Promise.resolve({ id: bookingId }) },
        )
      ).status,
    ).toBe(201);
    expect((await Booking.findById(bookingId))!.status).toBe("confirmed");
    const change = await BookingChange.findOne({ bookingId });
    await staff();
    const body = {
      action: "review",
      requestId: String(change!._id),
      approved: true,
      note: "Cancellation reviewed and approved",
    };
    expect(
      (
        await reviewChange(request(body), {
          params: Promise.resolve({ id: bookingId }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await reviewChange(request(body), {
          params: Promise.resolve({ id: bookingId }),
        })
      ).status,
    ).toBe(409);
    expect((await Slot.findById(slot._id))!.reservedCount).toBe(0);
    expect(await RefundRequest.countDocuments()).toBe(0);
  });
  it("moves a paid booking to a new slot atomically after staff approval", async () => {
    const { zone, slot, hold } = await reservation();
    await Hold.deleteOne({ _id: hold._id });
    const next = await Slot.create({
      zoneId: zone._id,
      start: new Date(Date.now() + 86400_000),
      end: new Date(Date.now() + 90000_000),
      capacity: 1,
    });
    await Booking.updateOne({ _id: bookingId }, { $set: { slotId: slot._id } });
    await requestChange(
      request({
        kind: "reschedule",
        reason: "A later collection is needed",
        preferredDate: new Date(Date.now() + 86400_000)
          .toISOString()
          .slice(0, 10),
      }),
      { params: Promise.resolve({ id: bookingId }) },
    );
    const change = await BookingChange.findOne({ bookingId });
    await staff();
    expect(
      (
        await reviewChange(
          request({
            action: "review",
            requestId: String(change!._id),
            approved: true,
            slotId: String(next._id),
            note: "New collection time agreed",
          }),
          { params: Promise.resolve({ id: bookingId }) },
        )
      ).status,
    ).toBe(200);
    expect(String((await Booking.findById(bookingId))!.slotId)).toBe(
      String(next._id),
    );
    expect((await Slot.findById(slot._id))!.reservedCount).toBe(0);
    expect((await Slot.findById(next._id))!.reservedCount).toBe(1);
  });
  it("prevents concurrent over-refunds and sends the approved refund once", async () => {
    await Payment.create({
      bookingId,
      providerRef: "cs_refund_test",
      providerIntentId: "pi_refund_test",
      amountMinor: 12000,
      status: "paid",
    });
    const body = {
      action: "refund",
      amountMinor: 10000,
      note: "Approved partial customer refund",
    };
    const responses = await Promise.all([
      reviewChange(request(body), {
        params: Promise.resolve({ id: bookingId }),
      }),
      reviewChange(request(body), {
        params: Promise.resolve({ id: bookingId }),
      }),
    ]);
    expect(responses.map((row) => row.status).sort()).toEqual([200, 422]);
    expect(await RefundRequest.countDocuments()).toBe(1);
    process.env.STRIPE_SECRET_KEY = "isolated-test-only";
    provider.refund.mockResolvedValue({ id: "re_test", charge: "ch_test" });
    provider.charge.mockResolvedValue({
      amount_refunded: 10000,
      refunded: false,
      refunds: { data: [{ id: "re_test", status: "succeeded" }] },
    });
    expect(await processRefunds()).toBe(1);
    expect(await processRefunds()).toBe(0);
    expect(provider.refund).toHaveBeenCalledTimes(1);
    expect((await Booking.findById(bookingId))!.refundsMinor).toBe(10000);
    expect((await RefundRequest.findOne())!.status).toBe("confirmed");
  });
  it("issues one immutable invoice for a verified payment", async () => {
    await CompanyProfile.create({
      key: "company",
      legalName: "Test Company",
      address: "10 Test Street",
      vatNumber: "TEST-VAT",
      approved: true,
    });
    const responses = await Promise.all([
      issueInvoice(request({}), { params: Promise.resolve({ id: bookingId }) }),
      issueInvoice(request({}), { params: Promise.resolve({ id: bookingId }) }),
    ]);
    expect(responses.map((row) => row.status)).toEqual([200, 200]);
    expect(await Invoice.countDocuments()).toBe(1);
    expect((await Invoice.findOne())!.number).toMatch(/^INV-\d{4}-000001$/);
  });
  it("consumes customer password reset links once and invalidates old session versions", async () => {
    const user = await User.findOne({ role: "customer" });
    expect((await forgotPassword(request({ email: user!.email }))).status).toBe(
      200,
    );
    const email = await Notification.findOne({ event: "password_reset" });
    const token = new URL(
      email!.href!,
      "https://example.test",
    ).searchParams.get("token");
    const data = { token, password: "ResetApprovedPassword123!" };
    const results = await Promise.all([
      resetPassword(request(data)),
      resetPassword(request(data)),
    ]);
    expect(results.map((row) => row.status).sort()).toEqual([200, 422]);
    const saved = await User.findById(user!._id);
    expect(saved!.sessionVersion).toBe(1);
    expect(await bcrypt.compare(data.password, saved!.passwordHash)).toBe(true);
  });
  it("lets reviewers assign company vehicle evidence without bypassing activation checks", async () => {
    const reviewer = actor.id;
    const app = await DriverApplication.findOne({ userId: driverId });
    const required = ["identity", "licence", "carrier"];
    const own = await UploadAsset.create(
      required.map((kind) => ({
        publicId: `driver/${kind}`,
        ownerId: driverId,
        purpose: "driver_document",
      })),
    );
    await DriverApplication.updateOne(
      { _id: app!._id },
      {
        $set: {
          ownsVan: false,
          status: "submitted",
          hasFullUkLicence: true,
          documents: own.map((asset, index) => ({
            kind: required[index],
            assetId: asset._id,
          })),
        },
      },
    );
    const kinds = [
      "insurance",
      "mot",
      "vehicle_front",
      "vehicle_side",
      "vehicle_load",
    ];
    const assets = await UploadAsset.create(
      kinds.map((kind) => ({
        publicId: `company/${kind}`,
        ownerId: reviewer,
        purpose: "driver_document",
      })),
    );
    const expiry = new Date(Date.now() + 365 * 86400_000)
      .toISOString()
      .slice(0, 10);
    const body = {
      version: 0,
      vehicleRegistration: "TEST123",
      vehicleMakeModel: "Test Transit",
      vehicleClass: "Van",
      vanSize: "Large van",
      maximumWeightKg: 3500,
      capacityKg: 1000,
      capacityM3: 16,
      insuranceExpiresAt: expiry,
      motExpiresAt: expiry,
      vehicleTaxConfirmed: true,
      note: "Company vehicle checked and assigned",
      documents: assets.map((asset, index) => ({
        kind: kinds[index],
        assetId: String(asset._id),
      })),
    };
    expect(
      (
        await companyVehicle(request(body), {
          params: Promise.resolve({ id: String(app!._id) }),
        })
      ).status,
    ).toBe(200);
    const saved = await DriverApplication.findById(app!._id);
    expect(saved!.documents).toHaveLength(8);
    expect(saved!.checks?.vehicle).toBe(false);
    expect(
      (await UploadAsset.findById(assets[0]._id))!.ownerId?.toString(),
    ).toBe(driverId);
  });
  it("onboards businesses and scopes collection reports to their organisation", async () => {
    const response = await onboardBusiness(
      request({
        name: "Audit business",
        legalName: "Audit Business Ltd",
        managerName: "Test customer",
        managerEmail: "customer@example.test",
        billingEmail: "billing@example.test",
      }),
    );
    expect(response.status).toBe(201);
    const org = await Organization.findOne({ name: "Audit business" });
    const user = await owner();
    actor.role = "business";
    actor.organizationId = String(org!._id);
    await Booking.updateOne(
      { _id: bookingId },
      {
        $set: {
          organizationId: org!._id,
          status: "verified",
          scheduledAt: new Date(),
        },
      },
    );
    const result = await report(
      new Request("https://example.test/api/business/reports"),
    );
    expect(result.status).toBe(200);
    expect((await result.json()).summary.collections).toBe(1);
    expect((await User.findById(user._id))!.organizationId?.toString()).toBe(
      String(org!._id),
    );
  });
  it("reconciles an unknown provider result only when it matches the approved refund", async () => {
    await Payment.create({
      bookingId,
      providerRef: "cs_manual_refund",
      providerIntentId: "pi_manual_refund",
      amountMinor: 12000,
      status: "paid",
    });
    const item = await RefundRequest.create({
      bookingId,
      requestedBy: actor.id,
      amountMinor: 3000,
      reason: "Manual reconciliation test",
      status: "review",
    });
    const body = {
      action: "reconcile_refund",
      requestId: String(item._id),
      providerRef: "re_manual_test",
    };
    provider.refundLookup.mockResolvedValue({
      id: body.providerRef,
      amount: 3000,
      payment_intent: "pi_manual_refund",
      charge: "ch_manual",
      status: "succeeded",
      metadata: { refundRequestId: "wrong-request" },
    });
    expect(
      (
        await reviewChange(request(body), {
          params: Promise.resolve({ id: bookingId }),
        })
      ).status,
    ).toBe(422);
    provider.refundLookup.mockResolvedValue({
      id: body.providerRef,
      amount: 3000,
      payment_intent: "pi_manual_refund",
      charge: "ch_manual",
      status: "succeeded",
      metadata: { refundRequestId: String(item._id) },
    });
    provider.charge.mockResolvedValue({
      amount_refunded: 3000,
      refunded: false,
    });
    expect(
      (
        await reviewChange(request(body), {
          params: Promise.resolve({ id: bookingId }),
        })
      ).status,
    ).toBe(200);
    expect((await RefundRequest.findById(item._id))!.status).toBe("confirmed");
    expect((await Booking.findById(bookingId))!.refundsMinor).toBe(3000);
    expect(provider.refund).not.toHaveBeenCalled();
  });
  it("keeps approved tax treatment stable while company policy drafts are edited", async () => {
    await CompanyProfile.create({
      key: "company",
      approved: false,
      vatRegistered: true,
      vatRate: 0.2,
      approvedTax: {
        vatRegistered: false,
        vatRate: 0,
        pricesIncludeVat: false,
      },
    });
    const quote = await quotePrice({
      kind: "load",
      postcode: "SW1A 1AA",
      loadKey: "mini",
      stairs: false,
      longCarry: false,
      specialHandling: false,
    });
    expect(quote.vatMinor).toBe(0);
    expect(quote.totalMinor).toBe(5900);
  });
});
