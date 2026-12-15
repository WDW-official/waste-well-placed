import { afterEach, expect, it, vi } from "vitest";
import { emailOrigin, sendEmail } from "./notifications";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  ["", "Waste Well Placed <bookings@example.test>"],
  ["notifications@example.test", "notifications@example.test"],
])(
  "sends through Resend with the configured sender (%s)",
  async (primary, from) => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("NOTIFICATION_FROM_EMAIL", primary);
    vi.stubEnv("EMAIL_FROM", "Waste Well Placed <bookings@example.test>");
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);

    await expect(
      sendEmail("customer@example.test", "Booking update", "<p>Confirmed</p>"),
    ).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledWith("https://api.resend.com/emails", {
      method: "POST",
      signal: expect.any(AbortSignal),
      headers: {
        "Idempotency-Key": expect.stringMatching(/^wwp-/),
        Authorization: "Bearer re_test",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: ["customer@example.test"],
        subject: "Booking update",
        html: "<p>Confirmed</p>",
      }),
    });
  },
);

it("skips the provider call when no sender is configured", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NOTIFICATION_FROM_EMAIL", " ");
  vi.stubEnv("EMAIL_FROM", "");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);

  await expect(
    sendEmail("customer@example.test", "Update", "Text"),
  ).resolves.toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps the same provider idempotency key on a temporary error", async () => {
  vi.useFakeTimers();
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NOTIFICATION_FROM_EMAIL", "bookings@example.test");
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response());
  vi.stubGlobal("fetch", fetch);
  const result = sendEmail("customer@example.test", "Test", "Text", "test-id");
  await vi.advanceTimersByTimeAsync(1200);
  expect(await result).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [, options] of fetch.mock.calls)
    expect(options?.headers).toMatchObject({
      "Idempotency-Key": "wwp-test-id",
    });
});

it("uses the public email origin without changing local checkout URLs", () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
  vi.stubEnv("EMAIL_SITE_URL", "https://www.wastewellplaced.co.uk/");
  expect(emailOrigin()).toBe("https://www.wastewellplaced.co.uk");
});
