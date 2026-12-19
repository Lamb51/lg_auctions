// Minimal email sender using Resend's HTTP API. If RESEND_API_KEY is not set,
// emails are skipped (logged only) so the site still works.
export async function sendEmail(to: string | null | undefined, subject: string, html: string) {
  if (!to) return;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[email skipped] to=${to} subject=${subject}`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html }),
    });
  } catch (e) {
    console.error("email failed", e);
  }
}

export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const siteName = () => process.env.NEXT_PUBLIC_SITE_NAME || "Auctions";
