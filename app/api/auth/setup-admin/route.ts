import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { createPasswordRecord, validatePassword } from '@/lib/password-auth';
import { createSession, jsonError, sessionCookie } from '@/lib/server-auth';

export async function GET() {
  try {
    const identity = await getChatGPTUser();
    if (!identity) return Response.json({ available: false });
    const admin = await env.DB.prepare(
      "SELECT password_hash AS passwordHash FROM users WHERE lower(email) = lower(?) AND role = 'admin'",
    )
      .bind(identity.email)
      .first<{ passwordHash?: string | null }>();
    const count = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM users',
    ).first<{ count: number }>();
    return Response.json({
      available:
        (Boolean(admin) && admin?.passwordHash == null) ||
        Number(count?.count ?? 0) === 0,
    });
  } catch {
    return Response.json({ available: false });
  }
}

export async function POST(request: Request) {
  try {
    const identity = await getChatGPTUser();
    if (!identity)
      return Response.json(
        { error: 'Administrator identity could not be verified.' },
        { status: 403 },
      );
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      fullName?: string;
    };
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    if (email !== identity.email.toLowerCase())
      return Response.json(
        { error: 'Use the email connected to this administrator.' },
        { status: 403 },
      );
    const passwordError = validatePassword(password);
    if (passwordError)
      return Response.json({ error: passwordError }, { status: 400 });

    const existing = await env.DB.prepare(
      "SELECT id, password_hash AS passwordHash FROM users WHERE lower(email) = lower(?) AND role = 'admin'",
    )
      .bind(email)
      .first<{ id: number; passwordHash?: string | null }>();
    if (existing?.passwordHash)
      return Response.json(
        { error: 'Administrator login is already configured.' },
        { status: 409 },
      );
    const passwordRecord = await createPasswordRecord(password);
    const now = Date.now();
    let userId = existing?.id;
    if (userId) {
      await env.DB.prepare(
        `UPDATE users SET password_hash=?, password_salt=?, password_iterations=?,
         email_verified_at=?, active=1, approval_status='approved' WHERE id=?`,
      )
        .bind(
          passwordRecord.passwordHash,
          passwordRecord.passwordSalt,
          passwordRecord.passwordIterations,
          now,
          userId,
        )
        .run();
    } else {
      const count = await env.DB.prepare(
        'SELECT COUNT(*) AS count FROM users',
      ).first<{ count: number }>();
      if (Number(count?.count ?? 0) > 0)
        return Response.json(
          { error: 'Administrator account was not found.' },
          { status: 403 },
        );
      const created = await env.DB.prepare(
        `INSERT INTO users (email, full_name, role, active, approval_status,
         email_verified_at, password_hash, password_salt, password_iterations, created_at)
         VALUES (?, ?, 'admin', 1, 'approved', ?, ?, ?, ?, ?) RETURNING id`,
      )
        .bind(
          email,
          body.fullName?.trim() || identity.fullName || email,
          now,
          passwordRecord.passwordHash,
          passwordRecord.passwordSalt,
          passwordRecord.passwordIterations,
          now,
        )
        .first<{ id: number }>();
      userId = created?.id;
    }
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
