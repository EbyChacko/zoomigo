import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    const user = await requireAppUser();
    const result = await env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
    )
      .bind(user.id)
      .all<{
        id: number;
        trip_id: number | null;
        title: string;
        body: string;
        status: string;
        created_at: number;
      }>();
    const targetSection = (
      title: string,
      body: string,
      tripId?: number | null,
    ) => {
      const content = `${title} ${body}`;
      if (
        tripId &&
        (user.role === 'driver' || user.role === 'admin') &&
        /approval needed|needs approval|^Updated (to-school|to-home) trip/i.test(
          title,
        )
      )
        return 'driver-trips';
      if (/payment|fee/i.test(content)) return 'fees-payments';
      if (/signup/i.test(content)) return 'admin-dashboard';
      if (/account/i.test(content)) return 'account';
      if (tripId || /trip|driver|route/i.test(content))
        return user.role === 'driver'
          ? 'driver-trips'
          : user.role === 'admin'
            ? 'admin-dashboard'
            : 'parent-booking';
      return 'dashboard';
    };
    return Response.json(
      result.results.map((row) => ({
        ...row,
        targetSection: targetSection(
          row.title,
          row.body,
          Number(row.trip_id) || null,
        ),
      })),
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAppUser(undefined, request);
    const body = (await request.json().catch(() => ({}))) as {
      id?: number;
      tripId?: number;
    };
    const now = Date.now();
    if (body.id) {
      await env.DB.prepare(
        "UPDATE notifications SET status = 'read', read_at = ? WHERE id = ? AND user_id = ? AND status != 'read'",
      )
        .bind(now, body.id, user.id)
        .run();
    } else if (body.tripId) {
      await env.DB.prepare(
        "UPDATE notifications SET status = 'read', read_at = ? WHERE trip_id = ? AND user_id = ? AND status != 'read'",
      )
        .bind(now, body.tripId, user.id)
        .run();
    } else {
      await env.DB.prepare(
        "UPDATE notifications SET status = 'read', read_at = ? WHERE user_id = ? AND status != 'read'",
      )
        .bind(now, user.id)
        .run();
    }
    const remaining = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND status != 'read'",
    )
      .bind(user.id)
      .first<{ count: number }>();
    return Response.json({ ok: true, unread: Number(remaining?.count ?? 0) });
  } catch (error) {
    return jsonError(error);
  }
}
