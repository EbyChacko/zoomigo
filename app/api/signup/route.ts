import { env } from '@/lib/cloudflare-workers-shim';
import { createPasswordRecord, validatePassword } from '@/lib/password-auth';
import { jsonError } from '@/lib/server-auth';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      role?: string;
      fullName?: string;
      phone?: string;
      address?: string;
      eircode?: string;
    };
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    if (!/^\S+@\S+\.\S+$/.test(email))
      return Response.json(
        { error: 'Enter a valid email address.' },
        { status: 400 },
      );
    const passwordError = validatePassword(password);
    if (passwordError)
      return Response.json({ error: passwordError }, { status: 400 });
    if (
      !['driver', 'parent'].includes(body.role ?? '') ||
      !body.fullName?.trim() ||
      !body.phone?.trim()
    )
      return Response.json(
        { error: 'Choose a role and add your name and phone number.' },
        { status: 400 },
      );

    const existing = await env.DB.prepare(
      'SELECT id FROM users WHERE lower(email) = lower(?)',
    )
      .bind(email)
      .first();
    if (existing)
      return Response.json(
        { error: 'An account already exists for this email.' },
        { status: 409 },
      );

    const passwordRecord = await createPasswordRecord(password);
    const fullName = body.fullName.trim();
    const now = Date.now();
    const created = await env.DB.prepare(
      `INSERT INTO users (email, full_name, role, phone, address, eircode, active,
       approval_status, password_hash, password_salt, password_iterations, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 'pending', ?, ?, ?, ?) RETURNING id`,
    )
      .bind(
        email,
        fullName,
        body.role,
        body.phone.trim(),
        body.address?.trim() || null,
        body.eircode?.trim().toUpperCase() || null,
        passwordRecord.passwordHash,
        passwordRecord.passwordSalt,
        passwordRecord.passwordIterations,
        now,
      )
      .first<{ id: number }>();
    if (!created) throw new Error('Signup failed');

    const admins = await env.DB.prepare(
      "SELECT id FROM users WHERE role = 'admin' AND active = 1",
    ).all<{ id: number }>();
    if (admins.results.length)
      await env.DB.batch(
        admins.results.map((admin) =>
          env.DB.prepare(
            "INSERT INTO notifications (user_id, channel, title, body, status, created_at) VALUES (?, 'in_app', 'New signup awaiting approval', ?, 'delivered', ?)",
          ).bind(admin.id, `${fullName} requested ${body.role} access.`, now),
        ),
      );
    return Response.json(
      { id: created.id, status: 'pending' },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
