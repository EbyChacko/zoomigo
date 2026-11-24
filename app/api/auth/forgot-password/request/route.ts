import { env } from '@/lib/cloudflare-workers-shim';
import {
  createVerificationCode,
  hashPasswordResetCode,
  maskEmail,
  sendPasswordResetEmail,
  VERIFICATION_CODE_TTL_MS,
  VERIFICATION_RESEND_DELAY_MS,
} from '@/lib/email-verification';
import { jsonError } from '@/lib/server-auth';
import { reserveAuthEmailSend } from '@/lib/auth-email-budget';

const GENERIC_MESSAGE =
  'If an active Zoomigo account uses this email, a reset code has been sent.';

export async function POST(request: Request) {
  const startedAt = Date.now();
  try {
    const body = (await request.json()) as { email?: string };
    const email = body.email?.trim().toLowerCase() ?? '';
    if (!/^\S+@\S+\.\S+$/.test(email))
      return Response.json(
        { error: 'Enter a valid email address.' },
        { status: 400 },
      );

    const now = Date.now();
    const user = await env.DB.prepare(
      `SELECT id, full_name AS "fullName" FROM users
       WHERE lower(email)=lower(?) AND active=1 AND email_verified_at IS NOT NULL`,
    )
      .bind(email)
      .first<{ id: number; fullName: string }>();
    const previous = user
      ? await env.DB.prepare(
          `SELECT resend_available_at AS "resendAvailableAt"
           FROM password_reset_challenges WHERE email=?`,
        )
          .bind(email)
          .first<{ resendAvailableAt: number }>()
      : null;

    if (user && (!previous || previous.resendAvailableAt <= now)) {
      const code = createVerificationCode();
      try {
        await reserveAuthEmailSend();
        const codeHash = hashPasswordResetCode(email, code);
        await sendPasswordResetEmail({ email, fullName: user.fullName, code });
        await env.DB.prepare(
          `INSERT INTO password_reset_challenges
           (email, code_hash, expires_at, resend_available_at, attempt_count,
            max_attempts, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, 5, ?, ?)
           ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,
           expires_at=excluded.expires_at,
           resend_available_at=excluded.resend_available_at,
           attempt_count=0, max_attempts=5, updated_at=excluded.updated_at`,
        )
          .bind(
            email,
            codeHash,
            now + VERIFICATION_CODE_TTL_MS,
            now + VERIFICATION_RESEND_DELAY_MS,
            now,
            now,
          )
          .run();
      } catch (error) {
        if (!(error instanceof Response))
          console.error('Password reset email delivery failed.', error);
      }
    }

    const minimumResponseMs = 650;
    const remainingDelay = minimumResponseMs - (Date.now() - startedAt);
    if (remainingDelay > 0)
      await new Promise((resolve) => setTimeout(resolve, remainingDelay));

    return Response.json(
      {
        ok: true,
        message: GENERIC_MESSAGE,
        maskedEmail: maskEmail(email),
        resendAfterSeconds: VERIFICATION_RESEND_DELAY_MS / 1000,
      },
      { status: 202, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
