export function getResendConfig() {
  return {
    apiKey: process.env.RESEND_API_KEY?.trim(),
    from:
      process.env.NOTIFICATION_FROM_EMAIL?.trim() ||
      process.env.EMAIL_FROM?.trim(),
  };
}

export async function sendEmail(to: string, subject: string, html: string) {
  const { apiKey, from } = getResendConfig();
  if (!apiKey || !from) return false;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
    }),
  });
  if (!response.ok) {
    console.error("Notification delivery failed", response.status);
    return false;
  }
  return true;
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
