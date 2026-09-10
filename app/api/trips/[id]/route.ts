import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireAppUser(['driver', 'admin']);
    const tripId = Number((await params).id);
    const body = await request.json() as { action?: string; targetDriverId?: number };
    const now = Date.now();
    if (!tripId || !['accept', 'decline', 'transfer', 'complete', 'reassign'].includes(body.action ?? '')) return Response.json({ error: 'Invalid trip action' }, { status: 400 });

    if (body.action === 'accept') {
      const result = await env.DB.prepare("UPDATE trips SET status = 'accepted', assigned_driver_id = ?, updated_at = ? WHERE id = ? AND status = 'awaiting' AND assigned_driver_id = ?").bind(actor.id, now, tripId, actor.id).run();
      if (!result.meta.changes) return Response.json({ error: 'Trip has already been accepted or changed' }, { status: 409 });
    } else if (body.action === 'decline') {
      const result = await env.DB.prepare("UPDATE trips SET status = 'declined', assigned_driver_id = NULL, updated_at = ? WHERE id = ? AND assigned_driver_id = ? AND status IN ('awaiting', 'accepted')").bind(now, tripId, actor.id).run();
      if (!result.meta.changes) return Response.json({ error: 'Trip cannot be declined' }, { status: 409 });
    } else if (body.action === 'transfer' || body.action === 'reassign') {
      const target = Number(body.targetDriverId);
      if (!target) return Response.json({ error: 'A replacement driver is required' }, { status: 400 });
      await env.DB.batch([
        env.DB.prepare("UPDATE trips SET status = 'transferred', assigned_driver_id = ?, updated_at = ? WHERE id = ?").bind(target, now, tripId),
        env.DB.prepare("INSERT INTO trip_transfers (trip_id, from_driver_id, to_driver_id, status, created_at, resolved_at) VALUES (?, ?, ?, 'accepted', ?, ?)").bind(tripId, actor.id, target, now, now),
      ]);
    } else {
      await env.DB.prepare("UPDATE trips SET status = 'completed', updated_at = ? WHERE id = ? AND assigned_driver_id = ? AND status = 'accepted'").bind(now, tripId, actor.id).run();
    }

    await env.DB.prepare("INSERT INTO audit_events (actor_user_id, entity_type, entity_id, action, details_json, created_at) VALUES (?, 'trip', ?, ?, ?, ?)").bind(actor.id, tripId, body.action, JSON.stringify({ targetDriverId: body.targetDriverId ?? null }), now).run();
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
