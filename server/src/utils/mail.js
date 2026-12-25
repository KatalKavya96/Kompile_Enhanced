import { Resend } from "resend";

const isProduction = () => process.env.NODE_ENV === "production";

// Without a Resend key nobody can finish an email sign-up, so production only
// offers it once email works. Development keeps the forms visible.
export const isEmailConfigured = () => Boolean(process.env.RESEND_API_KEY) || !isProduction();

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderEmail({ name, intro, button, link, outro }) {
  const e = escapeHtml;
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,sans-serif;color:#27272a">
<div style="max-width:520px;margin:0 auto;padding:32px;background:#fff;border-radius:12px;line-height:1.6">
<p style="margin-top:0;font-size:20px;font-weight:bold">Kompile</p>
<p>Hi ${e(name)},</p>
<p>${e(intro)}</p>
<p><a href="${e(link)}" style="display:inline-block;padding:12px 20px;background:#c2410c;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold">${e(button)}</a></p>
<p style="font-size:13px;color:#52525b">If the button doesn't work, open this link:<br>${e(link)}</p>
<p style="font-size:13px;color:#52525b">${e(outro)}</p>
</div></body></html>`;
  const text = [`Hi ${name},`, intro, `${button}: ${link}`, outro].join("\n\n");
  return { html, text };
}

export async function sendEmail({ email, subject, content }) {
  if (!process.env.RESEND_API_KEY && !isProduction()) {
    console.log(`Email to ${email} (${subject}): ${content.link}`);
    return null;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { data, error } = await resend.emails.send({
    from: process.env.MAIL_FROM || "Kompile <onboarding@resend.dev>",
    to: email,
    subject,
    ...renderEmail(content),
  });
  if (error) throw new Error(error.message || "Resend refused the email");
  return data;
}

export const verificationEmail = (name, link) => ({
  name,
  intro: "Welcome to Kompile! Confirm this is your email to finish signing up. The link works for 20 minutes.",
  button: "Confirm your account",
  link,
  outro: "Didn't sign up for Kompile? Don't click the button, and ignore this email.",
});

export const passwordResetEmail = (name, link) => ({
  name,
  intro: "We got a request to reset the password of your account. The link works for 20 minutes.",
  button: "Reset password",
  link,
  outro: "Didn't ask for this? Ignore this email and your password stays the same.",
});
