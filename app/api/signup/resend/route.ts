import { env } from '@/lib/cloudflare-workers-shim';
import {
  createVerificationCode,
  EmailServiceError,
  hashVerificationCode,
  sendVerificationEmail,
  VERIFICATION_CODE_TTL_MS,
  VERIFICATION_RESEND_DELAY_MS,
} from '@/lib/email-verification';
import { jsonError } from '@/lib/server-auth';
import { reserveAuthEmailSend } from '@/lib/auth-email-budget';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string };
    const email = body.email?.trim().toLowerCase() ?? '';
    const challenge = await env.DB.prepare(
      `SELECT full_name AS "fullName", resend_available_at AS "resendAvailableAt"
       FROM email_verification_challenges WHERE email = ?`,
    )
      .bind(email)
      .first<{ fullName: string; resendAvailableAt: number }>();
    if (!challenge)
      return Response.json(
        { error: 'This verification request was not found. Sign up again.' },
        { status: 404 },
      );
    const now = Date.now();
    if (challenge.resendAvailableAt > now)
      return Response.json(
        {
          error: 'Please wait before requesting another code.',
          retryAfterSeconds: Math.ceil(
            (challenge.resendAvailableAt - now) / 1000,
          ),
        },
        { status: 429 },
      );

    await reserveAuthEmailSend();
    const code = createVerificationCode();
    await sendVerificationEmail({
      email,
      fullName: challenge.fullName,
      code,
    });
    await env.DB.prepare(
      `UPDATE email_verification_challenges SET code_hash = ?, expires_at = ?,
       resend_available_at = ?, attempt_count = 0, updated_at = ?
       WHERE email = ?`,
    )
      .bind(
        hashVerificationCode(email, code),
        now + VERIFICATION_CODE_TTL_MS,
        now + VERIFICATION_RESEND_DELAY_MS,
        now,
        email,
      )
      .run();
    return Response.json({
      ok: true,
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
