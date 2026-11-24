import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    await requireAppUser(['admin']);
    const result = await env.DB.prepare(
      "SELECT id, full_name AS fullName, email, role, phone, created_at AS createdAt FROM users WHERE approval_status = 'pending' ORDER BY created_at DESC",
    ).all();
    return Response.json(result.results);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAppUser(['admin'], request);
    const body = (await request.json()) as {
      userId?: number;
      decision?: string;
    };
    if (!body.userId || !['approve', 'reject'].includes(body.decision ?? ''))
      return Response.json(
        { error: 'Invalid approval decision.' },
        { status: 400 },
      );
    const pendingSignup = await env.DB.prepare(
      "SELECT id, created_at AS createdAt FROM users WHERE id=? AND approval_status='pending'",
    )
      .bind(body.userId)
      .first<{ id: number; createdAt: number }>();
    if (!pendingSignup)
      return Response.json(
        { error: 'Signup was already reviewed.' },
        { status: 409 },
      );
    const approved = body.decision === 'approve';
    const result = await env.DB.prepare(
      "UPDATE users SET active = ?, approval_status = ? WHERE id = ? AND approval_status = 'pending'",
    )
      .bind(approved ? 1 : 0, approved ? 'approved' : 'rejected', body.userId)
      .run();
    if (!result.meta.changes)
      return Response.json(
        { error: 'Signup was already reviewed.' },
        { status: 409 },
      );
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO notifications (user_id, channel, title, body, status, created_at) VALUES (?, 'in_app', ?, ?, 'delivered', ?)",
      ).bind(
        body.userId,
        approved ? 'Account approved' : 'Account not approved',
        approved
          ? 'You can now use Zoomigo.'
          : 'Contact Zoomigo support for more information.',
        now,
      ),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id, entity_type, entity_id, action, details_json, created_at) VALUES (?, 'user', ?, ?, '{}', ?)",
      ).bind(admin.id, body.userId, approved ? 'approved' : 'rejected', now),
      env.DB.prepare(
        "UPDATE notifications SET status='read', read_at=? WHERE title='New verified signup awaiting approval' AND created_at=? AND status!='read'",
      ).bind(now, pendingSignup.createdAt),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
