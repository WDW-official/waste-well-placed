import { afterEach, expect, it, vi } from "vitest";
import { sendEmail } from "./notifications";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  ["", "Waste Well Placed <bookings@example.test>"],
  ["notifications@example.test", "notifications@example.test"],
])("sends through Resend with the configured sender (%s)", async (primary, from) => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NOTIFICATION_FROM_EMAIL", primary);
  vi.stubEnv("EMAIL_FROM", "Waste Well Placed <bookings@example.test>");
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
    new Response(null, { status: 200 }),
  );
  vi.stubGlobal("fetch", fetch);

  await expect(
    sendEmail("customer@example.test", "Booking update", "<p>Confirmed</p>"),
  ).resolves.toBe(true);
  expect(fetch).toHaveBeenCalledWith("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer re_test", "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: ["customer@example.test"],
      subject: "Booking update",
      html: "<p>Confirmed</p>",
    }),
  });
});

it("skips the provider call when no sender is configured", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NOTIFICATION_FROM_EMAIL", " ");
  vi.stubEnv("EMAIL_FROM", "");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);

  await expect(sendEmail("customer@example.test", "Update", "Text")).resolves.toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});
