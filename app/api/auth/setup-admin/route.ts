import { env } from '@/lib/cloudflare-workers-shim';
import { createPasswordRecord, validatePassword } from '@/lib/password-auth';
import { createSession, jsonError, sessionCookie } from '@/lib/server-auth';

export async function GET() {
  try {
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
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      fullName?: string;
    };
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

    const count = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM users',
    ).first<{ count: number }>();
    if (Number(count?.count ?? 0) > 0)
      return Response.json(
        { error: 'Administrator setup is already complete.' },
        { status: 409 },
      );
    const passwordRecord = await createPasswordRecord(password);
    const now = Date.now();
    const created = await env.DB.prepare(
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
    const userId = created?.id;
    if (!userId) throw new Error('Administrator setup failed');
    const token = await createSession(userId);
    return Response.json(
      { ok: true },
      { headers: { 'Set-Cookie': sessionCookie(token) } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
