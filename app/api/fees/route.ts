import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';
import { expireUnattendedTrips } from '@/lib/trip-lifecycle';

const feeSelect = `SELECT f.id, f.trip_id AS tripId, f.trip_leg_id AS tripLegId,
f.parent_id AS parentId, f.child_id AS childId, f.driver_id AS driverId,
f.service_date AS serviceDate, f.direction, f.amount, f.status,
f.approved_at AS approvedAt, p.full_name AS parentName,
COALESCE(NULLIF(c.full_name,''),TRIM(c.first_name || ' ' || c.last_name)) AS childName,
d.full_name AS driverName, s.name AS schoolName, tl.pickup_time AS pickupTime,
COALESCE((SELECT SUM(py.amount) FROM payments py WHERE py.fee_id=f.id),0) AS paid
FROM fees f
JOIN users p ON p.id=f.parent_id
JOIN children c ON c.id=f.child_id
LEFT JOIN users d ON d.id=f.driver_id
JOIN trips t ON t.id=f.trip_id
JOIN schools s ON s.id=t.school_id
JOIN trip_legs tl ON tl.id=f.trip_leg_id`;

export async function GET(request: Request) {
  try {
    const actor = await requireAppUser();
    await expireUnattendedTrips();
    const view = new URL(request.url).searchParams.get('view');
    let predicate = '1=1';
    let bindings: number[] = [];
    if (actor.role === 'parent' || view === 'parent') {
      predicate = 'f.parent_id=?';
      bindings = [actor.id];
    } else if (actor.role === 'driver' || view === 'driver') {
      predicate = 'f.driver_id=?';
      bindings = [actor.id];
    }
    const feeStatement = env.DB.prepare(
      `${feeSelect} WHERE ${predicate} ORDER BY f.service_date DESC, tl.pickup_time DESC`,
    );
    const fees = bindings.length
      ? await feeStatement.bind(...bindings).all<Record<string, unknown>>()
      : await feeStatement.all<Record<string, unknown>>();
    const paymentPredicate =
      predicate === '1=1'
        ? '1=1'
        : predicate === 'f.parent_id=?'
          ? 'py.parent_id=?'
          : 'py.received_by_driver_id=?';
    const paymentStatement = env.DB.prepare(
      `SELECT py.id, py.fee_id AS feeId, py.trip_id AS tripId,
       py.parent_id AS parentId, py.amount,
       py.received_at AS receivedAt, py.note, p.full_name AS parentName,
       d.id AS driverId, d.full_name AS driverName,
       COALESCE(NULLIF(c.full_name,''),TRIM(c.first_name || ' ' || c.last_name)) AS childName,
       f.service_date AS serviceDate, f.direction
       FROM payments py JOIN users p ON p.id=py.parent_id
       JOIN users d ON d.id=py.received_by_driver_id
       LEFT JOIN fees f ON f.id=py.fee_id
       LEFT JOIN children c ON c.id=COALESCE(py.child_id,f.child_id)
       WHERE ${paymentPredicate} ORDER BY py.received_at DESC`,
    );
    const payments = bindings.length
      ? await paymentStatement.bind(...bindings).all()
      : await paymentStatement.all();
    return Response.json({
      fees: fees.results.map((fee) => ({
        ...fee,
        balance: Math.max(0, Number(fee.amount) - Number(fee.paid)),
      })),
      payments: payments.results,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAppUser(['driver', 'admin']);
    const body = (await request.json()) as {
      parentId?: number;
      driverId?: number;
      amount?: number;
      note?: string;
    };
    const parentId = Number(body.parentId);
    const driverId = actor.role === 'admin' ? Number(body.driverId) : actor.id;
    const amountInCents = Math.round(Number(body.amount) * 100);
    if (!parentId || !driverId || !amountInCents || amountInCents <= 0)
      return Response.json(
        { error: 'Choose a parent and enter the amount received.' },
        { status: 400 },
      );
    const driver = await env.DB.prepare(
      "SELECT id FROM users WHERE id=? AND active=1 AND (role='admin' OR (role='driver' AND approval_status='approved'))",
    )
      .bind(driverId)
      .first();
    if (!driver)
      return Response.json(
        { error: 'Choose an active approved driver.' },
        { status: 400 },
      );
    const outstanding = await env.DB.prepare(
      `SELECT f.id, f.trip_id AS tripId, f.parent_id AS parentId,
       f.child_id AS childId, f.amount, f.service_date AS serviceDate,
       COALESCE((SELECT SUM(amount) FROM payments WHERE fee_id=f.id),0) AS paid
       FROM fees f
       WHERE f.parent_id=? AND f.driver_id=? AND f.status IN ('due','part_paid')
       ORDER BY f.service_date, f.id`,
    )
      .bind(parentId, driverId)
      .all<{
        id: number;
        tripId: number;
        parentId: number;
        childId: number;
        amount: number;
        paid: number;
        serviceDate: string;
      }>();
    const totalDueInCents = outstanding.results.reduce(
      (sum, fee) =>
        sum + Math.max(0, Math.round((fee.amount - fee.paid) * 100)),
      0,
    );
    if (!outstanding.results.length || amountInCents > totalDueInCents)
      return Response.json(
        {
          error: `Enter an amount no greater than the outstanding balance of ${(totalDueInCents / 100).toFixed(2)} EUR.`,
        },
        { status: 400 },
      );
    const now = Date.now();
    let remainingInCents = amountInCents;
    const statements = [];
    let allocations = 0;
    for (const fee of outstanding.results) {
      if (remainingInCents <= 0) break;
      const feeDueInCents = Math.max(
        0,
        Math.round((fee.amount - fee.paid) * 100),
      );
      const allocatedInCents = Math.min(remainingInCents, feeDueInCents);
      if (!allocatedInCents) continue;
      const allocated = allocatedInCents / 100;
      const nextStatus =
        allocatedInCents >= feeDueInCents ? 'paid' : 'part_paid';
      statements.push(
        env.DB.prepare(
          'INSERT INTO payments (trip_id,fee_id,child_id,parent_id,received_by_driver_id,amount,received_at,note) VALUES (?,?,?,?,?,?,?,?)',
        ).bind(
          fee.tripId,
          fee.id,
          fee.childId,
          fee.parentId,
          driverId,
          allocated,
          now,
          body.note?.trim() || null,
        ),
        env.DB.prepare('UPDATE fees SET status=?,updated_at=? WHERE id=?').bind(
          nextStatus,
          now,
          fee.id,
        ),
        env.DB.prepare(
          "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'fee',?,'payment_received',?,?)",
        ).bind(
          actor.id,
          fee.id,
          JSON.stringify({
            amount: allocated,
            receiptAmount: amountInCents / 100,
            receivedByDriverId: driverId,
          }),
          now,
        ),
      );
      allocations += 1;
      remainingInCents -= allocatedInCents;
    }
    const firstFee = outstanding.results[0];
    statements.push(
      env.DB.prepare(
        "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Payment received',?,'delivered',?)",
      ).bind(
        parentId,
        firstFee.tripId,
        `${(amountInCents / 100).toFixed(2)} EUR was recorded against your outstanding trip fees.`,
        now,
      ),
    );
    await env.DB.batch(statements);
    return Response.json({
      received: amountInCents / 100,
      balance: (totalDueInCents - amountInCents) / 100,
      allocations,
    });
  } catch (error) {
    return jsonError(error);
  }
}
