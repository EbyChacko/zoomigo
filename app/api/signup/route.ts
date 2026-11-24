import { env } from '@/lib/cloudflare-workers-shim';
import {
  createVerificationCode,
  EmailServiceError,
  hashVerificationCode,
  maskEmail,
  sendVerificationEmail,
  VERIFICATION_CODE_TTL_MS,
  VERIFICATION_RESEND_DELAY_MS,
} from '@/lib/email-verification';
import { createPasswordRecord, validatePassword } from '@/lib/password-auth';
import { jsonError } from '@/lib/server-auth';
import { reserveAuthEmailSend } from '@/lib/auth-email-budget';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      role?: string;
      fullName?: string;
      phone?: string;
      address?: string;
      eircode?: string;
    };
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    const fullName = body.fullName?.trim() ?? '';
    const phone = body.phone?.trim() ?? '';
    if (!/^\S+@\S+\.\S+$/.test(email))
      return Response.json(
        { error: 'Enter a valid email address.' },
        { status: 400 },
      );
    const passwordError = validatePassword(password);
    if (passwordError)
      return Response.json({ error: passwordError }, { status: 400 });
    if (!['driver', 'parent'].includes(body.role ?? '') || !fullName || !phone)
      return Response.json(
        { error: 'Choose a role and add your name and phone number.' },
        { status: 400 },
      );

    const existing = await env.DB.prepare(
      'SELECT id FROM users WHERE lower(email) = lower(?)',
    )
      .bind(email)
      .first();
    if (existing)
      return Response.json(
        { error: 'An account already exists for this email.' },
        { status: 409 },
      );

    const previous = await env.DB.prepare(
      'SELECT resend_available_at AS "resendAvailableAt" FROM email_verification_challenges WHERE email = ?',
    )
      .bind(email)
      .first<{ resendAvailableAt: number }>();
    const now = Date.now();
    if (previous?.resendAvailableAt && previous.resendAvailableAt > now)
      return Response.json(
        {
          error: 'Please wait before requesting another verification code.',
          retryAfterSeconds: Math.ceil(
            (previous.resendAvailableAt - now) / 1000,
          ),
        },
        { status: 429 },
      );

    await reserveAuthEmailSend();
    const code = createVerificationCode();
    const codeHash = hashVerificationCode(email, code);
    const passwordRecord = await createPasswordRecord(password);
    await sendVerificationEmail({ email, fullName, code });

    await env.DB.prepare(
      `INSERT INTO email_verification_challenges
       (email, full_name, role, phone, address, eircode, password_hash,
        password_salt, password_iterations, code_hash, expires_at,
        resend_available_at, attempt_count, max_attempts, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 5, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
       full_name=excluded.full_name, role=excluded.role, phone=excluded.phone,
       address=excluded.address, eircode=excluded.eircode,
       password_hash=excluded.password_hash, password_salt=excluded.password_salt,
       password_iterations=excluded.password_iterations,
       code_hash=excluded.code_hash, expires_at=excluded.expires_at,
       resend_available_at=excluded.resend_available_at, attempt_count=0,
       max_attempts=5, updated_at=excluded.updated_at`,
    )
      .bind(
        email,
        fullName,
        body.role,
        phone,
        body.address?.trim() || null,
        body.eircode?.trim().toUpperCase() || null,
        passwordRecord.passwordHash,
        passwordRecord.passwordSalt,
        passwordRecord.passwordIterations,
        codeHash,
        now + VERIFICATION_CODE_TTL_MS,
        now + VERIFICATION_RESEND_DELAY_MS,
        now,
        now,
      )
      .run();

    return Response.json({
      verificationRequired: true,
      email,
      maskedEmail: maskEmail(email),
      expiresInSeconds: VERIFICATION_CODE_TTL_MS / 1000,
      resendAfterSeconds: VERIFICATION_RESEND_DELAY_MS / 1000,
    });
  } catch (error) {
    if (error instanceof EmailServiceError) {
      console.error(error.message);
      return Response.json({ error: error.userMessage }, { status: 503 });
    }
    return jsonError(error);
  }
}
