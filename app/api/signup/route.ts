import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { jsonError } from '@/lib/server-auth';

export async function POST(request: Request) {
  try {
    const identity = await getChatGPTUser();
    if (!identity)
      return Response.json(
        { error: 'Sign in before creating an account.' },
        { status: 401 },
      );
    const body = (await request.json()) as {
      role?: string;
      fullName?: string;
      phone?: string;
      address?: string;
      eircode?: string;
    };
    if (
      !['driver', 'parent'].includes(body.role ?? '') ||
      !body.fullName?.trim() ||
      !body.phone?.trim()
    )
      return Response.json(
        { error: 'Choose a role and add your name and phone number.' },
        { status: 400 },
      );
    const fullName = body.fullName.trim();
    const phone = body.phone.trim();
    const existing = await env.DB.prepare(
      'SELECT id FROM users WHERE lower(email) = lower(?)',
    )
      .bind(identity.email)
      .first();
    if (existing)
      return Response.json(
        { error: 'An account already exists for this login.' },
        { status: 409 },
      );
    const now = Date.now();
    const created = await env.DB.prepare(
      "INSERT INTO users (auth_user_id, email, full_name, role, phone, address, eircode, active, approval_status, email_verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'pending', ?, ?) RETURNING id",
    )
      .bind(
        identity.userId,
        identity.email.toLowerCase(),
        fullName,
        body.role,
        phone,
        body.address?.trim() || null,
        body.eircode?.trim().toUpperCase() || null,
        now,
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
