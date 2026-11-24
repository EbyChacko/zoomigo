import { env } from '@/lib/cloudflare-workers-shim';
import {
  passwordResetCodeMatches,
  sendPasswordChangedEmail,
} from '@/lib/email-verification';
import { createPasswordRecord, validatePassword } from '@/lib/password-auth';
import { jsonError } from '@/lib/server-auth';

const INVALID_CODE_MESSAGE =
  'The reset code is invalid or expired. Request a new code and try again.';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      code?: string;
      password?: string;
    };
    const email = body.email?.trim().toLowerCase() ?? '';
    const code = body.code?.trim() ?? '';
    const password = body.password ?? '';
    if (!/^\S+@\S+\.\S+$/.test(email) || !/^\d{6}$/.test(code))
      return Response.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });
    const passwordError = validatePassword(password);
    if (passwordError)
      return Response.json({ error: passwordError }, { status: 400 });

    const now = Date.now();
    const challenge = await env.DB.prepare(
      `SELECT code_hash AS "codeHash", expires_at AS "expiresAt",
       attempt_count AS "attemptCount", max_attempts AS "maxAttempts"
       FROM password_reset_challenges WHERE email=?`,
    )
      .bind(email)
      .first<{
        codeHash: string;
        expiresAt: number;
        attemptCount: number;
        maxAttempts: number;
      }>();
    if (
      !challenge ||
      challenge.expiresAt <= now ||
      challenge.attemptCount >= challenge.maxAttempts
    ) {
      if (challenge)
        await env.DB.prepare(
          'DELETE FROM password_reset_challenges WHERE email=?',
        )
          .bind(email)
          .run();
      return Response.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });
    }

    if (!passwordResetCodeMatches(email, code, challenge.codeHash)) {
      await env.DB.prepare(
        `UPDATE password_reset_challenges
         SET attempt_count=attempt_count+1, updated_at=? WHERE email=?`,
      )
        .bind(now, email)
        .run();
      return Response.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });
    }

    const user = await env.DB.prepare(
      `SELECT id, full_name AS "fullName", email FROM users
       WHERE lower(email)=lower(?) AND active=1 AND email_verified_at IS NOT NULL`,
    )
      .bind(email)
      .first<{ id: number; fullName: string; email: string }>();
    if (!user)
      return Response.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });

    const consumed = await env.DB.prepare(
      `DELETE FROM password_reset_challenges
       WHERE email=? AND code_hash=? AND expires_at>?
       AND attempt_count < max_attempts RETURNING email`,
    )
      .bind(email, challenge.codeHash, Date.now())
      .first<{ email: string }>();
    if (!consumed)
      return Response.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });

    const passwordRecord = await createPasswordRecord(password);
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE users SET password_hash=?, password_salt=?, password_iterations=?
         WHERE id=?`,
      ).bind(
        passwordRecord.passwordHash,
        passwordRecord.passwordSalt,
        passwordRecord.passwordIterations,
        user.id,
      ),
      env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),
      env.DB.prepare('DELETE FROM login_attempts WHERE email=?').bind(email),
      env.DB.prepare(
        `INSERT INTO audit_events
         (actor_user_id, entity_type, entity_id, action, details_json, created_at)
         VALUES (?, 'user', ?, 'password_reset', '{}', ?)`,
      ).bind(user.id, user.id, now),
    ]);

    try {
      await sendPasswordChangedEmail({
        email: user.email,
        fullName: user.fullName,
      });
    } catch (error) {
      console.error('Password change confirmation email failed.', error);
    }

    return Response.json(
      { ok: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
