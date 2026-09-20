import { env } from '@/lib/cloudflare-workers-shim';
import { verificationCodeMatches } from '@/lib/email-verification';
import { jsonError } from '@/lib/server-auth';

type Challenge = {
  id: number;
  codeHash: string;
  expiresAt: number;
  attemptCount: number;
  maxAttempts: number;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string; code?: string };
    const email = body.email?.trim().toLowerCase() ?? '';
    const code = body.code?.replace(/\s/g, '') ?? '';
    if (!/^\S+@\S+\.\S+$/.test(email) || !/^\d{6}$/.test(code))
      return Response.json(
        { error: 'Enter the six-digit code from your email.' },
        { status: 400 },
      );

    const challenge = await env.DB.prepare(
      `SELECT id, code_hash AS "codeHash", expires_at AS "expiresAt",
       attempt_count AS "attemptCount", max_attempts AS "maxAttempts"
       FROM email_verification_challenges WHERE email = ?`,
    )
      .bind(email)
      .first<Challenge>();
    if (!challenge)
      return Response.json(
        { error: 'This verification request was not found. Sign up again.' },
        { status: 404 },
      );
    if (challenge.expiresAt <= Date.now())
      return Response.json(
        { error: 'This code has expired. Request a new code.' },
        { status: 410 },
      );
    if (challenge.attemptCount >= challenge.maxAttempts)
      return Response.json(
        { error: 'Too many incorrect attempts. Request a new code.' },
        { status: 429 },
      );
    if (!verificationCodeMatches(email, code, challenge.codeHash)) {
      await env.DB.prepare(
        'UPDATE email_verification_challenges SET attempt_count = attempt_count + 1, updated_at = ? WHERE id = ?',
      )
        .bind(Date.now(), challenge.id)
        .run();
      return Response.json(
        { error: 'That verification code is incorrect.' },
        { status: 400 },
      );
    }

    const now = Date.now();
    const created = await env.DB.prepare(
      `WITH verified AS (
         DELETE FROM email_verification_challenges
         WHERE id = ? AND email = ? AND code_hash = ? AND expires_at > ?
         AND attempt_count < max_attempts
         RETURNING email, full_name, role, phone, address, eircode,
         password_hash, password_salt, password_iterations
       )
       INSERT INTO users
       (email, full_name, role, phone, address, eircode, active,
        approval_status, email_verified_at, password_hash, password_salt,
        password_iterations, created_at)
       SELECT email, full_name, role, phone, address, eircode, 0, 'pending', ?,
       password_hash, password_salt, password_iterations, ? FROM verified
       RETURNING id, full_name AS "fullName", role`,
    )
      .bind(challenge.id, email, challenge.codeHash, now, now, now)
      .first<{ id: number; fullName: string; role: string }>();
    if (!created)
      return Response.json(
        { error: 'This code can no longer be used. Sign up again.' },
        { status: 409 },
      );

    const admins = await env.DB.prepare(
      "SELECT id FROM users WHERE role = 'admin' AND active = 1",
    ).all<{ id: number }>();
    if (admins.results.length)
      await env.DB.batch(
        admins.results.map((admin) =>
          env.DB.prepare(
            "INSERT INTO notifications (user_id, channel, title, body, status, created_at) VALUES (?, 'in_app', 'New verified signup awaiting approval', ?, 'delivered', ?)",
          ).bind(
            admin.id,
            `${created.fullName} verified their email and requested ${created.role} access.`,
            now,
          ),
        ),
      );
    return Response.json(
      { id: created.id, status: 'pending', emailVerified: true },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
