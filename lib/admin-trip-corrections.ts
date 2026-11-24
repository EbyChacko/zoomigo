import { env } from '@/lib/cloudflare-workers-shim';

export async function correctUnattendedTrip(
  tripId: number,
  direction: 'school' | 'home',
  adminId: number,
) {
  return env.DB.transaction(async (db) => {
    // Use the same lock order as receipt and transfer operations.
    const fee = await db
      .prepare(
        'SELECT id, status FROM fees WHERE trip_id=? AND direction=? FOR UPDATE',
      )
      .bind(tripId, direction)
      .first<{ id: number; status: string }>();
    const trip = await db
      .prepare('SELECT parent_id AS parentId FROM trips WHERE id=? FOR UPDATE')
      .bind(tripId)
      .first<{ parentId: number }>();
    const leg = await db
      .prepare(
        'SELECT id, status, assigned_driver_id AS driverId FROM trip_legs WHERE trip_id=? AND direction=? FOR UPDATE',
      )
      .bind(tripId, direction)
      .first<{ id: number; status: string; driverId: number | null }>();
    if (!trip || !leg)
      throw Response.json(
        { error: 'Trip direction not found.' },
        { status: 404 },
      );
    if (leg.status !== 'unattended')
      throw Response.json(
        { error: 'Only an unattended direction can be confirmed.' },
        { status: 409 },
      );
    if (!fee || !leg.driverId)
      throw Response.json(
        {
          error:
            'An assigned driver and a fee record are required to confirm this direction.',
        },
        { status: 409 },
      );
    const paid = await db
      .prepare('SELECT 1 FROM payments WHERE fee_id=? LIMIT 1')
      .bind(fee.id)
      .first();
    if (paid || !['void', 'awaiting_approval'].includes(fee.status))
      throw Response.json(
        { error: 'This direction already has an active fee or payment.' },
        { status: 409 },
      );
    const now = Date.now();
    const status = 'accepted';
    await db
      .prepare('UPDATE trip_legs SET status=?,updated_at=? WHERE id=?')
      .bind(status, now, leg.id)
      .run();
    await db
      .prepare(
        "UPDATE fees SET status='due',driver_id=?,approved_at=?,updated_at=? WHERE id=?",
      )
      .bind(leg.driverId, now, now, fee.id)
      .run();
    const rows = await db
      .prepare('SELECT status FROM trip_legs WHERE trip_id=?')
      .bind(tripId)
      .all<{ status: string }>();
    const statuses = rows.results.map((row) => row.status);
    const aggregate = statuses.every((value) => value === 'cancelled')
      ? 'cancelled'
      : statuses.includes('awaiting')
        ? 'awaiting'
        : statuses.includes('unattended')
          ? 'unattended'
          : statuses.includes('declined')
            ? 'declined'
            : statuses.includes('accepted')
              ? 'accepted'
              : 'completed';
    await db
      .prepare('UPDATE trips SET status=?,updated_at=? WHERE id=?')
      .bind(aggregate, now, tripId)
      .run();
    const label = direction === 'school' ? 'to-school' : 'to-home';
    const recipients = new Set([trip.parentId, leg.driverId]);
    await db.batch([
      db
        .prepare(
          "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'trip',?,'correct_unattended',?,?)",
        )
        .bind(
          adminId,
          tripId,
          JSON.stringify({ direction, from: 'unattended', to: status }),
          now,
        ),
      ...Array.from(recipients, (id) =>
        db
          .prepare(
            "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Trip confirmed',?,'delivered',?)",
          )
          .bind(
            id,
            tripId,
            `An administrator confirmed the ${label} trip. The original fare is now due.`,
            now,
          ),
      ),
    ]);
    return Response.json({ ok: true, status });
  });
}
