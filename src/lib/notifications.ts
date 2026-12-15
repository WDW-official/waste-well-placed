export function getResendConfig() {
  return {
    apiKey: process.env.RESEND_API_KEY?.trim(),
    from:
      process.env.NOTIFICATION_FROM_EMAIL?.trim() ||
      process.env.EMAIL_FROM?.trim(),
  };
}

export function emailOrigin() {
  const configured =
    process.env.EMAIL_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const fallback = "https://www.wastewellplaced.co.uk";
  if (!configured) return fallback;
  const url = new URL(configured);
  if (
    url.protocol === "https:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    return url.origin;
  return process.env.NODE_ENV === "production" ? fallback : url.origin;
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  deliveryId?: string,
) {
  const { apiKey, from } = getResendConfig();
  if (!apiKey || !from) return false;

  const body = JSON.stringify({ from, to: [to], subject, html });
  const headers = {
    "Idempotency-Key": "wwp-" + (deliveryId ?? crypto.randomUUID()),
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(6000),
        headers,
        body,
      });
      if (response.ok) return true;
      console.error("Notification delivery failed", response.status);
      if (response.status !== 429 && response.status < 500) return false;
    } catch {
      console.error("Notification provider unavailable");
    }
    if (!attempt) await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  return false;
}
export function emailSafe(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] || c,
  );
}
