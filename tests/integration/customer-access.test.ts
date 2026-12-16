import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { CustomerCode } from "@/lib/customer-code";
import { User, Quote, Slot, Booking } from "@/lib/models";
import { Notification, RateLimit } from "@/lib/operations/models";
import { POST as customerCode } from "@/app/api/auth/customer-code/route";
import { POST as reset } from "@/app/api/auth/reset-password/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as submitQuote } from "@/app/api/quotes/route";
import { POST as hold } from "@/app/api/slot-holds/route";
import { POST as book } from "@/app/api/bookings/route";
import { POST as initialise } from "@/app/api/payments/initialize/route";
import { ITEMS } from "@/lib/constants";
import { getSession } from "@/lib/auth";

const stripeCheckout = vi.hoisted(() => vi.fn());
vi.mock("@/lib/stripe", () => ({
  stripeClient: () => ({ checkout: { sessions: { create: stripeCheckout } } }),
}));
const jar = vi.hoisted(() => ({
  token: "",
  options: {} as Record<string, unknown>,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) =>
      key === "wwp_session" && jar.token ? { value: jar.token } : undefined,
    set: (_key: string, value: string, options: Record<string, unknown>) => {
      jar.token = value;
      jar.options = options;
    },
  }),
}));
const mail = vi.fn<typeof fetch>();
let replica: MongoMemoryReplSet;
const email = "customer@example.test";
const profile = { email, name: "Test Customer", phone: "+447123456789" };
const post = (data: unknown) =>
  new Request("https://example.test/api", {
    method: "POST",
    headers: {
      origin: "https://example.test",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  vi.stubEnv("MONGODB_URI", replica.getUri("customer_access"));
  vi.stubEnv("SESSION_SECRET", "only-for-isolated-customer-access-tests");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NOTIFICATION_FROM_EMAIL", "bookings@example.test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.test");
  await connectDB();
  await Promise.all([
    User.init(),
    CustomerCode.init(),
    Notification.init(),
    RateLimit.init(),
  ]);
  vi.stubGlobal("fetch", mail);
});
beforeEach(async () => {
  jar.token = "";
  mail
    .mockReset()
    .mockImplementation(async () => new Response(null, { status: 200 }));
  await Promise.all([
    User.deleteMany({}),
    CustomerCode.deleteMany({}),
    Notification.deleteMany({}),
    RateLimit.deleteMany({}),
  ]);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await mongoose.disconnect();
  await replica?.stop();
});
async function issue() {
  const result = await customerCode(
    post({ email: email.toUpperCase(), action: "send" }),
  );
  expect(result.status).toBe(200);
  const body = await result.json();
  expect(Object.keys(body)).toEqual(["challenge"]);
  const message = JSON.parse(String(mail.mock.calls.at(-1)?.[1]?.body));
  expect(message.to).toEqual([email]);
  const code = message.html.match(/<strong>(\d{6})<\/strong>/)?.[1];
  expect(code).toBeTruthy();
  return {
    ...profile,
    action: "verify",
    register: true,
    remember: true,
    challenge: body.challenge,
    code,
  };
}

it("creates one verified customer, sends one welcome email and invalidates remembered sessions on password setup", async () => {
  const payload = await issue();
  expect(await User.countDocuments()).toBe(0);
  const responses = await Promise.all([
    customerCode(post(payload)),
    customerCode(post(payload)),
  ]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 422]);
  expect(await User.countDocuments()).toBe(1);
  expect(await getSession()).toMatchObject({ ...profile, role: "customer" });
  expect(jar.options).toMatchObject({
    httpOnly: true,
    maxAge: 30 * 86400,
    sameSite: "lax",
  });
  expect(mail).toHaveBeenCalledTimes(2);
  const welcome = JSON.parse(String(mail.mock.calls[1][1]?.body));
  expect(welcome.html).toContain("https://example.test/account/bookings");
  const token = welcome.html.match(/reset-password\?token=([a-f0-9]{64})/)?.[1];
  expect(token).toBeTruthy();
  expect(
    await Notification.findOne({ event: "customer_welcome" }),
  ).toMatchObject({ status: "sent", email });
  expect(
    await Notification.countDocuments({ recipientId: { $exists: true } }),
  ).toBe(0);
  const beforeReset = await issue();
  const password = "test-password-only-123";
  expect((await reset(post({ token, password }))).status).toBe(200);
  expect(await getSession()).toBeNull();
  expect((await reset(post({ token, password }))).status).toBe(422);
  expect((await customerCode(post(beforeReset))).status).toBe(409);
  expect(
    (await login(post({ email, password, checkout: true, remember: false })))
      .status,
  ).toBe(200);
  expect(jar.options).not.toHaveProperty("maxAge");
  expect((await getSession())?.email).toBe(email);
});
it("signs in a returning customer without replacing their profile and links the quote to the correct account", async () => {
  const user = await User.create({
    ...profile,
    role: "customer",
    passwordHash: "existing-hash",
  });
  const code = await issue();
  expect(
    (
      await customerCode(
        post({ ...code, register: false, name: "New Name", phone: "" }),
      )
    ).status,
  ).toBe(200);
  expect(await getSession()).toMatchObject({
    ...profile,
    id: String(user._id),
  });
  expect((await User.findById(user._id))?.passwordHash).toBe("existing-hash");
  expect(mail).toHaveBeenCalledTimes(1);
  const quote = {
    ...profile,
    kind: "photo",
    type: "home",
    notes: "Sofa and three chairs",
    photos: [],
    consent: true,
  };
  expect(
    (await submitQuote(post({ ...quote, email: "other@example.test" }))).status,
  ).toBe(403);
  expect(
    (
      await hold(
        post({ slotId: String(user._id), email: "other@example.test" }),
      )
    ).status,
  ).toBe(403);
  const result = await submitQuote(post(quote));
  expect(result.status).toBe(201);
  expect(
    String(
      (await Quote.findOne({ reference: (await result.json()).reference }))
        ?.ownerId,
    ),
  ).toBe(String(user._id));
});
it("limits attempts, checks email and expiry, and never creates a session from a rejected code", async () => {
  const payload = await issue();
  expect(
    (await customerCode(post({ ...payload, email: "other@example.test" })))
      .status,
  ).toBe(422);
  for (let i = 0; i < 5; i++)
    expect(
      (
        await customerCode(
          post({
            ...payload,
            code: payload.code === "123456" ? "654321" : "123456",
          }),
        )
      ).status,
    ).toBe(422);
  expect((await customerCode(post(payload))).status).toBe(422);
  const expired = await issue();
  await CustomerCode.updateMany({}, { expiresAt: new Date(0) });
  expect((await customerCode(post(expired))).status).toBe(422);
  expect(await User.countDocuments()).toBe(0);
  expect(jar.token).toBe("");
});
it("does not grant staff access by code or register customers from the sign-in screen", async () => {
  const first = await issue();
  expect((await customerCode(post({ ...first, register: false }))).status).toBe(
    409,
  );
  await User.create({ ...profile, role: "admin", passwordHash: "test" });
  expect((await customerCode(post(await issue()))).status).toBe(403);
  expect(jar.token).toBe("");
});
it("removes the challenge when the email provider is unavailable", async () => {
  mail
    .mockRejectedValueOnce(new Error("delivery failed"))
    .mockRejectedValueOnce(new Error("delivery failed"));
  expect((await customerCode(post({ action: "send", email }))).status).toBe(
    503,
  );
  expect(await CustomerCode.countDocuments()).toBe(0);
});

it.each(["load", "items"])(
  "takes a new verified customer through a %s booking to Stripe without a second sign-in",
  async (kind) => {
    expect((await customerCode(post(await issue()))).status).toBe(200);
    const customer = await getSession();
    const slot = await Slot.create({
      start: new Date(Date.now() + 86400000),
      end: new Date(Date.now() + 93600000),
      capacity: 2,
    });
    const slotId = String(slot._id);
    const reserved = await hold(post({ slotId, email }));
    expect(reserved.status).toBe(201);
    const { holdId } = await reserved.json();
    const contact = { ...profile, business: false, whatsapp: false };
    const details = {
      kind,
      slotId,
      holdId,
      contact,
      ...(kind === "items"
        ? { items: [{ key: ITEMS[0].key, qty: 1 }] }
        : { loadKey: "mini" }),
      idempotencyKey: crypto.randomUUID(),
      postcode: "SW1A 1AA",
      address: {
        line1: "10 Example Street",
        city: "London",
        postcode: "SW1A 1AA",
      },
    };
    expect(
      (
        await book(
          post({
            ...details,
            contact: { ...contact, email: "other@example.test" },
          }),
        )
      ).status,
    ).toBe(403);
    const response = await book(post(details));
    expect(response.status).toBe(201);
    const { bookingId } = await response.json();
    const booking = await Booking.findById(bookingId);
    expect(String(booking?.userId)).toBe(customer?.id);
    expect(booking?.address?.line1).toBe(details.address.line1);
    stripeCheckout.mockResolvedValueOnce({
      id: "cs_test_" + kind,
      url: "https://checkout.stripe.com/test",
    });
    const checkout = await initialise(post({ bookingId }));
    expect(checkout.status).toBe(200);
    expect(stripeCheckout).toHaveBeenLastCalledWith(
      expect.objectContaining({
        customer_email: email,
        metadata: expect.objectContaining({ bookingId }),
      }),
      expect.anything(),
    );
  },
);
