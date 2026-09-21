import { env } from '@/lib/cloudflare-workers-shim';

function dublinNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
}

export async function expireUnattendedTrips() {
  const current = dublinNow();
  const overdue = await env.DB.prepare(
    `SELECT tl.id, tl.trip_id AS tripId, tl.direction,
      tl.assigned_driver_id AS driverId, t.parent_id AS parentId
     FROM trip_legs tl
     JOIN trips t ON t.id=tl.trip_id
     WHERE tl.status='awaiting'
       AND (t.service_date < ? OR (t.service_date = ? AND tl.pickup_time <= ?))`,
  )
    .bind(current.date, current.date, current.time)
    .all<{
      id: number;
      tripId: number;
      direction: 'school' | 'home';
      driverId: number | null;
      parentId: number;
    }>();

  if (!overdue.results.length) return;
  const now = Date.now();
  const affectedTrips = new Set<number>();
  for (const leg of overdue.results) {
    const changed = await env.DB.prepare(
      "UPDATE trip_legs SET status='unattended',updated_at=? WHERE id=? AND status='awaiting'",
    )
      .bind(now, leg.id)
      .run();
    if (!changed.meta.changes) continue;
    affectedTrips.add(leg.tripId);
    const directionLabel = leg.direction === 'school' ? 'to-school' : 'to-home';
    const statements = [
      env.DB.prepare(
        "UPDATE fees SET status='void',approved_at=NULL,updated_at=? WHERE trip_leg_id=? AND status='awaiting_approval'",
      ).bind(now, leg.id),
      env.DB.prepare(
        "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Trip unattended',?,'delivered',?)",
      ).bind(
        leg.parentId,
        leg.tripId,
        `The ${directionLabel} trip was not accepted before pickup time. No fee was charged.`,
        now,
      ),
    ];
    if (leg.driverId)
      statements.push(
        env.DB.prepare(
          "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Trip unattended',?,'delivered',?)",
        ).bind(
          leg.driverId,
          leg.tripId,
          `The ${directionLabel} request expired because it was not accepted before pickup time.`,
          now,
        ),
      );
    await env.DB.batch(statements);
  }

  for (const tripId of affectedTrips) {
    const rows = await env.DB.prepare(
      'SELECT status FROM trip_legs WHERE trip_id=?',
    )
      .bind(tripId)
      .all<{ status: string }>();
    const statuses = rows.results.map((row) => row.status);
    const aggregate = statuses.every((status) => status === 'cancelled')
      ? 'cancelled'
      : statuses.every((status) => status === 'completed')
        ? 'completed'
        : statuses.every((status) => status === 'accepted')
          ? 'accepted'
          : statuses.includes('unattended')
            ? 'unattended'
            : statuses.includes('declined')
              ? 'declined'
              : 'awaiting';
    await env.DB.prepare('UPDATE trips SET status=?,updated_at=? WHERE id=?')
      .bind(aggregate, now, tripId)
      .run();
  }
}
