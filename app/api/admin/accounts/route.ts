import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function POST(request: Request) {
  try {
    const admin = await requireAppUser(['admin'], request);
    const body = (await request.json()) as {
      email?: string;
      fullName?: string;
      role?: string;
      phone?: string;
      schoolIds?: number[];
    };
    const email = body.email?.trim().toLowerCase();
    const fullName = body.fullName?.trim();
    if (!email || !fullName || !['driver', 'parent'].includes(body.role ?? ''))
      return Response.json(
        { error: 'Invalid account details' },
        { status: 400 },
      );
    const now = Date.now();
    const created = await env.DB.prepare(
      'INSERT INTO users (email, full_name, role, phone, active, created_by, created_at) VALUES (?, ?, ?, ?, 1, ?, ?) RETURNING id',
    )
      .bind(email, fullName, body.role, body.phone ?? null, admin.id, now)
      .first<{ id: number }>();
    if (!created) throw new Error('Account insert failed');
    if (body.schoolIds?.length)
      await env.DB.batch(
        body.schoolIds.map((schoolId) =>
          env.DB.prepare(
            'INSERT INTO school_memberships (user_id, school_id) VALUES (?, ?)',
          ).bind(created.id, schoolId),
        ),
      );
    await env.DB.prepare(
      "INSERT INTO audit_events (actor_user_id, entity_type, entity_id, action, details_json, created_at) VALUES (?, 'user', ?, 'created', ?, ?)",
    )
      .bind(admin.id, created.id, JSON.stringify({ role: body.role }), now)
      .run();
    return Response.json({ id: created.id }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
