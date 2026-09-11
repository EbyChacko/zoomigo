import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    const user = await requireAppUser();
    const result = await env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
    )
      .bind(user.id)
      .all();
    return Response.json(result.results);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH() {
  try {
    const user = await requireAppUser();
    await env.DB.prepare(
      "UPDATE notifications SET status = 'read', read_at = ? WHERE user_id = ? AND status != 'read'",
    )
      .bind(Date.now(), user.id)
      .run();
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
