import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';

export const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
export const VERIFICATION_RESEND_DELAY_MS = 60 * 1000;

export class EmailServiceError extends Error {
  constructor(
    message: string,
    public readonly userMessage: string,
  ) {
    super(message);
    this.name = 'EmailServiceError';
  }
}

function requiredEnvironment(name: string) {
  const value = process.env[name]?.trim();
  if (!value)
    throw new EmailServiceError(
      `${name} is required for email verification.`,
      'Email delivery is temporarily unavailable. Please try again shortly.',
    );
  return value;
}

export function createVerificationCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function hashEmailCode(value: string) {
  const secret = requiredEnvironment('EMAIL_VERIFICATION_SECRET');
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function hashVerificationCode(email: string, code: string) {
  return hashEmailCode(`${email.toLowerCase()}:${code}`);
}

export function hashPasswordResetCode(email: string, code: string) {
  return hashEmailCode(`password-reset:${email.toLowerCase()}:${code}`);
}

export function verificationCodeMatches(
  email: string,
  code: string,
  expectedHash: string,
) {
  const actual = Buffer.from(hashVerificationCode(email, code), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function passwordResetCodeMatches(
  email: string,
  code: string,
  expectedHash: string,
) {
  const actual = Buffer.from(hashPasswordResetCode(email, code), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>'"]/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;',
      })[character] ?? character,
  );
}

function verificationMessage(input: { fullName: string; code: string }) {
  const safeName = escapeHtml(input.fullName);
  return {
    subject: `${input.code} is your Zoomigo verification code`,
    text: `Hello ${input.fullName},\n\nYour Zoomigo verification code is ${input.code}. It expires in 10 minutes.\n\nIf you did not request this account, you can ignore this email.`,
    html: `
      <div style="background:#fffaf0;padding:32px 16px;font-family:Arial,sans-serif;color:#202A44">
        <div style="max-width:520px;margin:auto;background:#fff;border:1px solid #f0dfb8;border-radius:24px;padding:32px;text-align:center">
          <div style="font-size:30px;font-weight:800;letter-spacing:-1px"><span style="color:#FF6B2C">Zoo</span><span style="color:#19C3C8">mi</span><span style="color:#6C4BD3">go</span></div>
          <h1 style="font-size:22px;margin:24px 0 8px">Verify your email</h1>
          <p style="line-height:1.6;margin:0 0 22px">Hello ${safeName}, enter this code to finish your Zoomigo signup.</p>
          <div style="display:inline-block;background:#FFE66D;border-radius:16px;padding:14px 24px;font-size:30px;font-weight:800;letter-spacing:8px">${input.code}</div>
          <p style="font-size:13px;line-height:1.5;color:#566078;margin:22px 0 0">This code expires in 10 minutes. If you did not request this account, you can safely ignore this email.</p>
        </div>
      </div>`,
  };
}

function passwordResetMessage(input: { fullName: string; code: string }) {
  const safeName = escapeHtml(input.fullName);
  return {
    subject: `${input.code} is your Zoomigo password reset code`,
    text: `Hello ${input.fullName},\n\nUse ${input.code} to reset your Zoomigo password. It expires in 10 minutes.\n\nIf you did not request this, you can ignore this email and your password will stay unchanged.`,
    html: `
      <div style="background:#fffaf0;padding:32px 16px;font-family:Arial,sans-serif;color:#202A44">
        <div style="max-width:520px;margin:auto;background:#fff;border:1px solid #f0dfb8;border-radius:24px;padding:32px;text-align:center">
          <div style="font-size:30px;font-weight:800;letter-spacing:-1px"><span style="color:#FF6B2C">Zoo</span><span style="color:#19C3C8">mi</span><span style="color:#6C4BD3">go</span></div>
          <h1 style="font-size:22px;margin:24px 0 8px">Reset your password</h1>
          <p style="line-height:1.6;margin:0 0 22px">Hello ${safeName}, enter this code in Zoomigo to choose a new password.</p>
          <div style="display:inline-block;background:#FFE66D;border-radius:16px;padding:14px 24px;font-size:30px;font-weight:800;letter-spacing:8px">${input.code}</div>
          <p style="font-size:13px;line-height:1.5;color:#566078;margin:22px 0 0">This code expires in 10 minutes. If you did not request it, ignore this email and your password will stay unchanged.</p>
        </div>
      </div>`,
  };
}

function passwordChangedMessage(input: { fullName: string }) {
  const safeName = escapeHtml(input.fullName);
  return {
    subject: 'Your Zoomigo password was changed',
    text: `Hello ${input.fullName},\n\nYour Zoomigo password was changed successfully. All other signed-in sessions were closed.\n\nIf you did not make this change, request another password reset immediately and contact the administrator.`,
    html: `
      <div style="background:#fffaf0;padding:32px 16px;font-family:Arial,sans-serif;color:#202A44">
        <div style="max-width:520px;margin:auto;background:#fff;border:1px solid #f0dfb8;border-radius:24px;padding:32px;text-align:center">
          <div style="font-size:30px;font-weight:800;letter-spacing:-1px"><span style="color:#FF6B2C">Zoo</span><span style="color:#19C3C8">mi</span><span style="color:#6C4BD3">go</span></div>
          <h1 style="font-size:22px;margin:24px 0 8px">Password changed</h1>
          <p style="line-height:1.6;margin:0">Hello ${safeName}, your Zoomigo password was changed successfully. All other signed-in sessions were closed.</p>
          <p style="font-size:13px;line-height:1.5;color:#96372d;margin:22px 0 0">If you did not make this change, reset your password immediately and contact the administrator.</p>
        </div>
      </div>`,
  };
}

function parseEmailFrom(value: string) {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (match) return { name: match[1].trim(), email: match[2].trim() };
  return { name: 'Zoomigo', email: value.trim() };
}

async function sendWithBrevo(input: {
  email: string;
  from: string;
  subject: string;
  text: string;
  html: string;
}) {
  const apiKey = requiredEnvironment('BREVO_API_KEY');
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: parseEmailFrom(input.from),
      to: [{ email: input.email }],
      subject: input.subject,
      textContent: input.text,
      htmlContent: input.html,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const details = await response.text();
    throw new Error(
      `Brevo API returned ${response.status}: ${details.slice(0, 300)}`,
    );
  }
  const result = (await response.json()) as { messageId?: string };
  console.info(
    `Zoomigo email accepted by Brevo (${result.messageId ?? 'no message id'}).`,
  );
}

async function sendWithResend(input: {
  email: string;
  from: string;
  subject: string;
  text: string;
  html: string;
}) {
  const apiKey = requiredEnvironment('RESEND_API_KEY');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: input.from,
      to: [input.email],
      subject: input.subject,
      text: input.text,
      html: input.html,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const details = await response.text();
    throw new Error(
      `Resend API returned ${response.status}: ${details.slice(0, 300)}`,
    );
  }
  const result = (await response.json()) as { id?: string };
  console.info(
    `Zoomigo email accepted by Resend (${result.id ?? 'no message id'}).`,
  );
}

async function sendEmail(input: {
  email: string;
  subject: string;
  text: string;
  html: string;
}) {
  const from = requiredEnvironment('EMAIL_FROM');
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();

  try {
    if (provider === 'brevo' || (!provider && process.env.BREVO_API_KEY)) {
      await sendWithBrevo({ ...input, from });
      return;
    }
    if (provider === 'resend' || (!provider && process.env.RESEND_API_KEY)) {
      await sendWithResend({ ...input, from });
      return;
    }
  } catch (error) {
    throw new EmailServiceError(
      `Email API delivery failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      'We could not send the email. Please try again shortly.',
    );
  }

  const host = requiredEnvironment('SMTP_HOST');
  const user = requiredEnvironment('SMTP_USER');
  const pass = requiredEnvironment('SMTP_PASS');
  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65_535)
    throw new Error('SMTP_PORT must be a valid port number.');
  const secure =
    process.env.SMTP_SECURE?.toLowerCase() === 'true' || port === 465;
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    const result = await transporter.sendMail({
      from,
      to: input.email,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    console.info(`Zoomigo email accepted by SMTP (${result.messageId}).`);
  } catch (error) {
    throw new EmailServiceError(
      `SMTP delivery failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      'We could not send the email. Please try again shortly.',
    );
  }
}

export async function sendVerificationEmail(input: {
  email: string;
  fullName: string;
  code: string;
}) {
  await sendEmail({ email: input.email, ...verificationMessage(input) });
}

export async function sendPasswordResetEmail(input: {
  email: string;
  fullName: string;
  code: string;
}) {
  await sendEmail({ email: input.email, ...passwordResetMessage(input) });
}

export async function sendPasswordChangedEmail(input: {
  email: string;
  fullName: string;
}) {
  await sendEmail({ email: input.email, ...passwordChangedMessage(input) });
}

export function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}
