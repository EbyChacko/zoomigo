import { env } from '@/lib/cloudflare-workers-shim';
import { sendPasswordChangedEmail } from '@/lib/email-verification';
import {
  createPasswordRecord,
  validatePassword,
  verifyPassword,
} from '@/lib/password-auth';
import {
  createSession,
  jsonError,
  requireAppUser,
  sessionCookie,
} from '@/lib/server-auth';

import { reservePasswordAttempt } from '@/lib/password-attempts';

export async function PATCH(request: Request) {
  try {
    const appUser = await requireAppUser(undefined, request);
    const body = (await request.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const currentPassword = body.currentPassword ?? '';
    const newPassword = body.newPassword ?? '';
    if (!currentPassword)
      return Response.json(
        { error: 'Enter your current password.' },
        { status: 400 },
      );
    const passwordError = validatePassword(newPassword);
    if (passwordError)
      return Response.json({ error: passwordError }, { status: 400 });

    const email = appUser.email.trim().toLowerCase();
    if (!(await reservePasswordAttempt(email)))
      return Response.json(
        { error: 'Too many attempts. Try again in 15 minutes.' },
        { status: 429 },
      );

    const user = await env.DB.prepare(
      `SELECT id, email, full_name AS "fullName",
       password_hash AS "passwordHash", password_salt AS "passwordSalt",
       password_iterations AS "passwordIterations"
       FROM users WHERE id=?`,
    )
      .bind(appUser.id)
      .first<{
        id: number;
        email: string;
        fullName: string;
        passwordHash: string;
        passwordSalt: string;
        passwordIterations: number;
      }>();
    if (!user)
      return Response.json({ error: 'Account not found.' }, { status: 404 });

    const currentPasswordValid = await verifyPassword(
      currentPassword,
      user.passwordHash,
      user.passwordSalt,
      user.passwordIterations,
    );
    if (!currentPasswordValid) {
      return Response.json(
        { error: 'Current password is incorrect.' },
        { status: 401 },
      );
    }
    const reusesCurrentPassword = await verifyPassword(
      newPassword,
      user.passwordHash,
      user.passwordSalt,
      user.passwordIterations,
    );
    if (reusesCurrentPassword)
      return Response.json(
        { error: 'Choose a password different from your current password.' },
        { status: 400 },
      );

    const now = Date.now();
    const passwordRecord = await createPasswordRecord(newPassword);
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
        'DELETE FROM password_reset_challenges WHERE email=?',
      ).bind(email),
      env.DB.prepare(
        `INSERT INTO notifications
         (user_id, channel, title, body, status, created_at)
         VALUES (?, 'in_app', 'Password changed',
         'Your Zoomigo password was changed and other signed-in sessions were closed.',
         'delivered', ?)`,
      ).bind(user.id, now),
      env.DB.prepare(
        `INSERT INTO audit_events
         (actor_user_id, entity_type, entity_id, action, details_json, created_at)
         VALUES (?, 'user', ?, 'password_changed', '{}', ?)`,
      ).bind(user.id, user.id, now),
    ]);

    const token = await createSession(user.id);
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
      {
        headers: {
          'Set-Cookie': sessionCookie(token),
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
