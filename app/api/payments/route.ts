import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function POST(request: Request) {
  try {
    const driver = await requireAppUser(['driver', 'admin']);
    const { tripId, amount, note } = (await request.json()) as {
      tripId?: number;
      amount?: number;
      note?: string;
    };
    const predicate =
      driver.role === 'admin'
        ? 'id = ?'
        : 'id = ? AND EXISTS (SELECT 1 FROM trip_legs WHERE trip_id=trips.id AND assigned_driver_id=?)';
    const trip = await env.DB.prepare(
      `SELECT id, parent_id AS parentId, total_price AS total, COALESCE((SELECT SUM(amount) FROM payments WHERE trip_id = trips.id), 0) AS paid FROM trips WHERE ${predicate}`,
    )
      .bind(
        ...(driver.role === 'admin'
          ? [Number(tripId)]
          : [Number(tripId), driver.id]),
      )
      .first<{ id: number; parentId: number; total: number; paid: number }>();
    const payment = Number(amount);
    if (!trip || !payment || payment <= 0 || payment > trip.total - trip.paid)
      return Response.json(
        { error: 'Invalid payment amount' },
        { status: 400 },
      );
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO payments (trip_id, parent_id, received_by_driver_id, amount, received_at, note) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(trip.id, trip.parentId, driver.id, payment, now, note ?? null),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id, entity_type, entity_id, action, details_json, created_at) VALUES (?, 'trip', ?, 'payment_received', ?, ?)",
      ).bind(driver.id, trip.id, JSON.stringify({ amount: payment }), now),
      env.DB.prepare(
        "INSERT INTO notifications (user_id, trip_id, channel, title, body, status, created_at) VALUES (?, ?, 'in_app', 'Payment received', ?, 'delivered', ?)",
      ).bind(
        trip.parentId,
        trip.id,
        `${payment.toFixed(2)} EUR was recorded by your driver.`,
        now,
      ),
    ]);
    return Response.json({
      paid: trip.paid + payment,
      balance: trip.total - trip.paid - payment,
    });
  } catch (error) {
    return jsonError(error);
  }
}
