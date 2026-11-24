import { env } from '@/lib/cloudflare-workers-shim';
import {
  createSession,
  jsonError,
  requireTrustedOrigin,
  sessionCookie,
} from '@/lib/server-auth';
import { verifyPassword } from '@/lib/password-auth';

import { reservePasswordAttempt } from '@/lib/password-attempts';

export async function POST(request: Request) {
  try {
    requireTrustedOrigin(request);
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    if (
      email.length > 254 ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      typeof password !== 'string' ||
      !password ||
      password.length > 128
    )
      return Response.json(
        { error: 'Enter your email and password.' },
        { status: 400 },
      );

    if (!(await reservePasswordAttempt(email)))
      return Response.json(
        { error: 'Too many attempts. Try again in 15 minutes.' },
        { status: 429 },
      );

    const user = await env.DB.prepare(
      `SELECT id, role, active, approval_status AS approvalStatus,
       password_hash AS passwordHash, password_salt AS passwordSalt,
       password_iterations AS passwordIterations
       FROM users WHERE lower(email) = lower(?)`,
    )
      .bind(email)
      .first<{
        id: number;
        role: string;
        active: number;
        approvalStatus: string;
        passwordHash?: string | null;
        passwordSalt?: string | null;
        passwordIterations?: number | null;
      }>();
    const valid = Boolean(
      user?.passwordHash &&
      user.passwordSalt &&
      user.passwordIterations &&
      (await verifyPassword(
        password,
        user.passwordHash,
        user.passwordSalt,
        user.passwordIterations,
      )),
    );
    if (!user || !valid) {
      return Response.json(
        { error: 'Email or password is incorrect.' },
        { status: 401 },
      );
    }
    await env.DB.prepare('DELETE FROM login_attempts WHERE email = ?')
      .bind(email)
      .run();
    if (!user.active || user.approvalStatus !== 'approved')
      return Response.json(
        {
          code: 'APPROVAL_REQUIRED',
          error: 'Admin Approval needed, contact admin.',
        },
        { status: 403 },
      );

    const token = await createSession(user.id);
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
