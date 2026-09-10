import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    const user = await requireAppUser();
    const predicate = user.role === 'admin' ? '1 = 1' : user.role === 'driver' ? 't.assigned_driver_id = ?' : 't.parent_id = ?';
    const statement = env.DB.prepare(`SELECT t.*, s.name AS school_name, p.full_name AS parent_name, d.full_name AS driver_name, COALESCE(SUM(pay.amount), 0) AS paid_amount FROM trips t JOIN schools s ON s.id = t.school_id JOIN users p ON p.id = t.parent_id LEFT JOIN users d ON d.id = t.assigned_driver_id LEFT JOIN payments pay ON pay.trip_id = t.id WHERE ${predicate} GROUP BY t.id ORDER BY t.service_date, t.pickup_time`);
    const result = user.role === 'admin' ? await statement.all() : await statement.bind(user.id).all();
    return Response.json(result.results);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const parent = await requireAppUser(['parent']);
    const body = await request.json() as {
      schoolId?: number;
      childIds?: number[];
      direction?: string;
      serviceDate?: string;
      pickupTime?: string;
      returnTime?: string;
      pickupAddress?: string;
      pickupEircode?: string;
    };
    const schoolId = Number(body.schoolId);
    const childIds = Array.isArray(body.childIds) ? body.childIds.map(Number) : [];
    const direction = body.direction ?? '';
    const serviceDate = body.serviceDate ?? '';
    const pickupTime = body.pickupTime ?? '';
    const pickupAddress = body.pickupAddress?.trim() ?? '';
    const pickupEircode = body.pickupEircode?.trim().toUpperCase() ?? '';
    if (!schoolId || !childIds.length || !['school', 'home', 'both'].includes(direction) || !/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) || !/^\d{2}:\d{2}$/.test(pickupTime) || !pickupAddress || !pickupEircode) return Response.json({ error: 'Invalid trip details' }, { status: 400 });

    const owned = await env.DB.prepare(`SELECT COUNT(*) AS count FROM children WHERE parent_id = ? AND school_id = ? AND id IN (${childIds.map(() => '?').join(',')}) AND active = 1`).bind(parent.id, schoolId, ...childIds).first<{ count: number }>();
    if (Number(owned?.count) !== childIds.length) return Response.json({ error: 'Invalid child selection' }, { status: 403 });

    const pricing = await env.DB.prepare('SELECT price_per_child_per_leg AS price FROM pricing_rules WHERE active = 1 AND (school_id = ? OR school_id IS NULL) AND (parent_id = ? OR parent_id IS NULL) ORDER BY parent_id IS NOT NULL DESC, school_id IS NOT NULL DESC, effective_from DESC LIMIT 1').bind(schoolId, parent.id).first<{ price: number }>();
    if (!pricing) return Response.json({ error: 'No active pricing rule' }, { status: 409 });
    const total = pricing.price * childIds.length * (direction === 'both' ? 2 : 1);
    const now = Date.now();
    const closesAt = new Date(`${serviceDate}T${pickupTime}:00+01:00`).getTime() + 90 * 60 * 1000;
    const inserted = await env.DB.prepare('INSERT INTO trips (parent_id, school_id, service_date, pickup_time, return_time, direction, pickup_address, pickup_eircode, child_count, price_per_child_per_leg, total_price, status, closes_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(parent.id, schoolId, serviceDate, pickupTime, body.returnTime ?? null, direction, pickupAddress, pickupEircode, childIds.length, pricing.price, total, 'awaiting', closesAt, now, now).first<{ id: number }>();
    if (!inserted) throw new Error('Trip insert failed');
    await env.DB.batch([
      ...childIds.map((childId) => env.DB.prepare('INSERT INTO trip_children (trip_id, child_id) VALUES (?, ?)').bind(inserted.id, childId)),
      env.DB.prepare("INSERT INTO audit_events (actor_user_id, entity_type, entity_id, action, details_json, created_at) VALUES (?, 'trip', ?, 'created', ?, ?)").bind(parent.id, inserted.id, JSON.stringify({ total, direction, childCount: childIds.length }), now),
    ]);
    return Response.json({ id: inserted.id, totalPrice: total, status: 'awaiting' }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
