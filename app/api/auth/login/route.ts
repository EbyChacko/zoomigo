import { env } from '@/lib/cloudflare-workers-shim';
import { createSession, jsonError, sessionCookie } from '@/lib/server-auth';
import { verifyPassword } from '@/lib/password-auth';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

async function recordFailedAttempt(
  email: string,
  previous?: { attemptCount: number; windowStartedAt: number } | null,
) {
  const now = Date.now();
  const inWindow = previous && now - previous.windowStartedAt < WINDOW_MS;
  const attemptCount = inWindow ? previous.attemptCount + 1 : 1;
  const windowStartedAt = inWindow ? previous.windowStartedAt : now;
  const lockedUntil = attemptCount >= MAX_ATTEMPTS ? now + WINDOW_MS : null;
  await env.DB.prepare(
    `INSERT INTO login_attempts (email, attempt_count, window_started_at, locked_until)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET attempt_count=excluded.attempt_count,
     window_started_at=excluded.window_started_at, locked_until=excluded.locked_until`,
  )
    .bind(email, attemptCount, windowStartedAt, lockedUntil)
    .run();
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    if (!email || !password)
      return Response.json(
        { error: 'Enter your email and password.' },
        { status: 400 },
      );

    const attempt = await env.DB.prepare(
      'SELECT attempt_count AS attemptCount, window_started_at AS windowStartedAt, locked_until AS lockedUntil FROM login_attempts WHERE email = ?',
    )
      .bind(email)
      .first<{
        attemptCount: number;
        windowStartedAt: number;
        lockedUntil?: number | null;
      }>();
    if (attempt?.lockedUntil && attempt.lockedUntil > Date.now())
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
      await recordFailedAttempt(email, attempt);
      return Response.json(
        { error: 'Email or password is incorrect.' },
        { status: 401 },
      );
    }
    if (!user.active || user.approvalStatus !== 'approved')
      return Response.json(
        {
          code: 'APPROVAL_REQUIRED',
          error: 'Admin Approval needed, contact admin.',
        },
        { status: 403 },
      );

    await env.DB.prepare('DELETE FROM login_attempts WHERE email = ?')
      .bind(email)
      .run();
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
