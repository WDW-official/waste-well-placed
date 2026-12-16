import {
  Schema,
  model,
  models,
  type Model,
  type InferSchemaType,
} from "mongoose";
const base = { timestamps: true };
const UserSchema = new Schema(
  {
    name: { type: String, required: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: String,
    passwordHash: { type: String, required: true },
    driverPasswordPending: { type: Boolean, default: false },
    driverAccessTokenHash: { type: String, select: false },
    driverAccessExpiresAt: { type: Date, select: false },
    driverAccessPurpose: { type: String, select: false },
    resetTokenHash: { type: String, select: false },
    resetTokenExpiresAt: { type: Date, select: false },
    sessionVersion: { type: Number, default: 0 },
    role: {
      type: String,
      enum: [
        "customer",
        "business",
        "crew",
        "driver",
        "finance",
        "compliance",
        "dispatcher",
        "admin",
        "superadmin",
      ],
      default: "customer",
    },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization" },
  },
  base,
);
const OrganizationSchema = new Schema(
  {
    name: String,
    legalName: String,
    managerId: { type: Schema.Types.ObjectId, ref: "User" },
    sites: [{ name: String, address: String, postcode: String }],
    billingEmail: String,
  },
  base,
);
const ServiceSchema = new Schema(
  {
    slug: { type: String, unique: true },
    title: String,
    description: String,
    category: String,
    image: String,
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    basePriceMinor: Number,
  },
  base,
);
const CatalogSchema = new Schema(
  {
    key: { type: String, unique: true },
    title: String,
    category: String,
    image: String,
    priceMinor: Number,
    active: { type: Boolean, default: true },
  },
  base,
);
const ZoneSchema = new Schema(
  {
    name: String,
    prefixes: [String],
    active: { type: Boolean, default: true },
    surchargeMinor: { type: Number, default: 0 },
    allowedDays: [Number],
    capacity: { type: Number, default: 3 },
  },
  base,
);
const SlotSchema = new Schema(
  {
    zoneId: { type: Schema.Types.ObjectId, ref: "Zone" },
    start: { type: Date, required: true },
    end: Date,
    capacity: { type: Number, default: 3 },
    reservedCount: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
SlotSchema.index({ zoneId: 1, start: 1 }, { unique: true });
const HoldSchema = new Schema(
  {
    slotId: { type: Schema.Types.ObjectId, ref: "Slot" },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    status: {
      type: String,
      enum: ["active", "consumed", "expired"],
      default: "active",
    },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);
// Holds must be reconciled with slot capacity before removal; never TTL-delete.
HoldSchema.index({ expiresAt: 1 });
const QuoteSchema = new Schema(
  {
    reference: { type: String, unique: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User" },
    customer: { name: String, email: String, phone: String },
    kind: { type: String, enum: ["load", "items", "photo"] },
    address: { line1: String, city: String, postcode: String, notes: String },
    details: Schema.Types.Mixed,
    photos: [{ publicId: String, secureUrl: String }],
    status: {
      type: String,
      enum: [
        "new",
        "reviewing",
        "awaiting_customer",
        "accepted",
        "expired",
        "rejected",
      ],
      default: "new",
    },
    priceMinor: Number,
    vatMinor: Number,
    totalMinor: Number,
    lineItems: [{ description: String, qty: Number, unitMinor: Number }],
    accessTokenHash: { type: String, select: false },
    accessTokenExpiresAt: Date,
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    version: { type: Number, default: 0 },
    revisions: [
      {
        priceMinor: Number,
        vatMinor: Number,
        totalMinor: Number,
        validUntil: Date,
        actorId: String,
        at: Date,
        lineItems: [{ description: String, qty: Number, unitMinor: Number }],
      },
    ],
    validUntil: Date,
    events: [{ action: String, actorId: String, at: Date }],
  },
  base,
);
QuoteSchema.index({ status: 1, createdAt: -1 });
const BookingSchema = new Schema(
  {
    contact: {
      name: String,
      email: String,
      phone: String,
      business: Boolean,
      whatsapp: Boolean,
    },
    photos: [{ publicId: String, secureUrl: String }],
    reference: { type: String, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization" },
    kind: String,
    quoteId: { type: Schema.Types.ObjectId, ref: "Quote" },
    source: String,
    version: { type: Number, default: 0 },
    assignmentId: { type: Schema.Types.ObjectId, ref: "Assignment" },
    facilityId: { type: Schema.Types.ObjectId, ref: "Facility" },
    paidMinor: { type: Number, default: 0 },
    refundsMinor: { type: Number, default: 0 },
    chargebackMinor: { type: Number, default: 0 },
    pricingVersion: { type: Number, default: 1 },
    expectedWeightKg: Number,
    expectedVolumeM3: Number,
    wasteType: { type: String, default: "mixed" },
    items: [{ key: String, title: String, qty: Number, unitMinor: Number }],
    loadKey: String,
    stairs: Boolean,
    longCarry: Boolean,
    address: { line1: String, city: String, postcode: String, notes: String },
    slotId: { type: Schema.Types.ObjectId, ref: "Slot" },
    scheduledAt: Date,
    holdId: { type: Schema.Types.ObjectId, ref: "Hold" },
    price: {
      subtotalMinor: Number,
      surchargeMinor: Number,
      surcharges: {
        type: new Schema(
          {
            area: Number,
            stairs: Number,
            longCarry: Number,
            specialHandling: Number,
          },
          { _id: false },
        ),
      },
      vatMinor: Number,
      totalMinor: Number,
      currency: { type: String, default: "GBP" },
    },
    paymentStatus: {
      type: String,
      enum: [
        "pending",
        "deposit_paid",
        "part_paid",
        "paid",
        "failed",
        "refunded",
      ],
      default: "pending",
    },
    status: {
      type: String,
      enum: [
        "pending_payment",
        "payment_review",
        "expired",
        "confirmed",
        "assigned",
        "en_route",
        "arrived",
        "awaiting_schedule",
        "collected",
        "at_facility",
        "evidence_submitted",
        "verified",
        "closed",
        "completed",
        "cancelled",
      ],
      default: "pending_payment",
    },
    assignedCrewId: { type: Schema.Types.ObjectId, ref: "User" },
    events: [{ status: String, note: String, at: Date, by: String }],
    evidence: {
      before: [String],
      after: [String],
      wasteDescription: String,
      ewcCode: String,
      weightKg: Number,
      transferNoteId: String,
    },
    notes: String,
    idempotencyKey: String,
    requestHash: String,
    checkoutExpiresAt: Date,
    slotReleasedAt: Date,
    cancelledAt: Date,
  },
  { timestamps: true },
);
BookingSchema.index({ quoteId: 1 }, { unique: true, sparse: true });
BookingSchema.index({ userId: 1, createdAt: -1 });
BookingSchema.index({ status: 1, scheduledAt: 1 });
BookingSchema.index(
  { idempotencyKey: 1, userId: 1 },
  { unique: true, sparse: true },
);
const PaymentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    provider: { type: String, default: "stripe" },
    providerRef: { type: String, unique: true },
    providerIntentId: { type: String, index: true },
    amountMinor: Number,
    status: { type: String, default: "pending" },
    verifiedAt: Date,
    rawEventId: String,
  },
  base,
);
PaymentSchema.index({ bookingId: 1, status: 1, verifiedAt: 1 });
const EnquirySchema = new Schema(
  {
    name: String,
    email: String,
    phone: String,
    company: String,
    message: String,
    type: String,
    status: { type: String, default: "new" },
  },
  base,
);
const AuditSchema = new Schema(
  {
    actorId: String,
    action: String,
    entity: String,
    entityId: String,
    detail: Schema.Types.Mixed,
  },
  base,
);
const PostSchema = new Schema(
  {
    slug: { type: String, unique: true },
    title: String,
    excerpt: String,
    body: String,
    image: String,
    published: { type: Boolean, default: false },
  },
  base,
);
export const User =
  (models.User as Model<InferSchemaType<typeof UserSchema>> | undefined) ||
  model("User", UserSchema);
export const Organization =
  (models.Organization as
    Model<InferSchemaType<typeof OrganizationSchema>> | undefined) ||
  model("Organization", OrganizationSchema);
export const Service =
  (models.Service as
    Model<InferSchemaType<typeof ServiceSchema>> | undefined) ||
  model("Service", ServiceSchema);
export const Catalog =
  (models.Catalog as
    Model<InferSchemaType<typeof CatalogSchema>> | undefined) ||
  model("Catalog", CatalogSchema);
export const Zone =
  (models.Zone as Model<InferSchemaType<typeof ZoneSchema>> | undefined) ||
  model("Zone", ZoneSchema);
export const Slot =
  (models.Slot as Model<InferSchemaType<typeof SlotSchema>> | undefined) ||
  model("Slot", SlotSchema);
export const Hold =
  (models.Hold as Model<InferSchemaType<typeof HoldSchema>> | undefined) ||
  model("Hold", HoldSchema);
export const Quote =
  (models.Quote as Model<InferSchemaType<typeof QuoteSchema>> | undefined) ||
  model("Quote", QuoteSchema);
export const Booking =
  (models.Booking as
    Model<InferSchemaType<typeof BookingSchema>> | undefined) ||
  model("Booking", BookingSchema);
export const Payment =
  (models.Payment as
    Model<InferSchemaType<typeof PaymentSchema>> | undefined) ||
  model("Payment", PaymentSchema);
export const Enquiry =
  (models.Enquiry as
    Model<InferSchemaType<typeof EnquirySchema>> | undefined) ||
  model("Enquiry", EnquirySchema);
export const Audit =
  (models.Audit as Model<InferSchemaType<typeof AuditSchema>> | undefined) ||
  model("Audit", AuditSchema);
export const Post =
  (models.Post as Model<InferSchemaType<typeof PostSchema>> | undefined) ||
  model("Post", PostSchema);
