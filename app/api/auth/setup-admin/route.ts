import { env } from '@/lib/cloudflare-workers-shim';
import { createPasswordRecord, validatePassword } from '@/lib/password-auth';
import {
  createSession,
  jsonError,
  requireTrustedOrigin,
  sessionCookie,
} from '@/lib/server-auth';
import { createHash, timingSafeEqual } from 'node:crypto';

function setupSecret() {
  const secret = process.env.ADMIN_SETUP_SECRET?.trim();
  return secret && secret.length >= 32 ? secret : null;
}

export async function GET() {
  try {
    if (!setupSecret()) return Response.json({ available: false });
    const count = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM users',
    ).first<{ count: number }>();
    return Response.json({ available: Number(count?.count ?? 0) === 0 });
  } catch {
    return Response.json({ available: false });
  }
}

export async function POST(request: Request) {
  try {
    requireTrustedOrigin(request);
    const secret = setupSecret();
    if (!secret)
      return Response.json({ error: 'Setup is disabled.' }, { status: 404 });
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      fullName?: string;
      setupCode?: string;
    };
    const digest = (value: string) =>
      createHash('sha256').update(value).digest();
    if (
      typeof body.setupCode !== 'string' ||
      !timingSafeEqual(digest(body.setupCode), digest(secret))
    )
      return Response.json(
        { error: 'Invalid administrator setup code.' },
        { status: 403 },
      );
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    if (!email || !/^\S+@\S+\.\S+$/.test(email))
      return Response.json(
        { error: 'Enter a valid administrator email.' },
        { status: 400 },
      );
    const passwordError = validatePassword(password);
    if (passwordError)
      return Response.json({ error: passwordError }, { status: 400 });

    const passwordRecord = await createPasswordRecord(password);
    const now = Date.now();
    const created = await env.DB.transaction(async (db) => {
      await db.prepare('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE').run();
      const count = await db
        .prepare('SELECT COUNT(*) AS count FROM users')
        .first<{ count: number }>();
      if (Number(count?.count ?? 0) > 0) return null;
      return db
        .prepare(
          `INSERT INTO users (email, full_name, role, active, approval_status,
       email_verified_at, password_hash, password_salt, password_iterations, created_at)
       VALUES (?, ?, 'admin', 1, 'approved', ?, ?, ?, ?, ?) RETURNING id`,
        )
        .bind(
          email,
          body.fullName?.trim() || email,
          now,
          passwordRecord.passwordHash,
          passwordRecord.passwordSalt,
          passwordRecord.passwordIterations,
          now,
        )
        .first<{ id: number }>();
    });
    if (!created)
      return Response.json(
        { error: 'Administrator setup is already complete.' },
        { status: 409 },
      );
    const token = await createSession(created.id);
    return Response.json(
      { ok: true },
      { headers: { 'Set-Cookie': sessionCookie(token) } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
