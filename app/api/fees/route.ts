import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';
import { expireUnattendedTrips } from '@/lib/trip-lifecycle';

const feeSelect = `SELECT f.id, f.trip_id AS tripId, f.trip_leg_id AS tripLegId,
f.parent_id AS parentId, f.child_id AS childId, f.driver_id AS driverId,
f.service_date AS serviceDate, f.direction, f.amount, f.status,
f.approved_at AS approvedAt, p.full_name AS parentName,
COALESCE(NULLIF(c.full_name,''),TRIM(c.first_name || ' ' || c.last_name)) AS childName,
d.full_name AS driverName, s.name AS schoolName, tl.pickup_time AS pickupTime,
tl.status AS legStatus,
COALESCE((SELECT SUM(py.amount) FROM payments py WHERE py.fee_id=f.id),0) AS paid
FROM fees f
JOIN users p ON p.id=f.parent_id
JOIN children c ON c.id=f.child_id
LEFT JOIN users d ON d.id=f.driver_id
JOIN trips t ON t.id=f.trip_id
JOIN schools s ON s.id=t.school_id
JOIN trip_legs tl ON tl.id=f.trip_leg_id`;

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
        balance: ['void', 'awaiting_approval'].includes(String(fee.status))
          ? 0
          : Math.max(0, Number(fee.amount) - Number(fee.paid)),
      })),
      payments: payments.results,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAppUser(['driver', 'admin'], request);
    await expireUnattendedTrips();
    const body = (await request.json()) as {
      action?: string;
      feeId?: number;
    };
    const feeId = Number(body.feeId);
    if (body.action !== 'void' || !feeId)
      return Response.json({ error: 'Invalid fee action.' }, { status: 400 });

    return await env.DB.transaction(async (db) => {
      await db
        .prepare('SELECT id FROM fees WHERE id=? AND driver_id=? FOR UPDATE')
        .bind(feeId, actor.id)
        .first();
      const fee = await db
        .prepare(
          `SELECT f.id, f.trip_id AS tripId, f.trip_leg_id AS tripLegId,
       f.parent_id AS parentId, f.driver_id AS driverId, f.amount, f.status,
       t.service_date AS serviceDate, tl.pickup_time AS pickupTime,
       tl.status AS legStatus,
       COALESCE((SELECT SUM(amount) FROM payments WHERE fee_id=f.id),0) AS paid
       FROM fees f JOIN trips t ON t.id=f.trip_id
       JOIN trip_legs tl ON tl.id=f.trip_leg_id
       WHERE f.id=? AND f.driver_id=?`,
        )
        .bind(feeId, actor.id)
        .first<{
          id: number;
          tripId: number;
          tripLegId: number;
          parentId: number;
          driverId: number;
          amount: number;
          status: string;
          serviceDate: string;
          pickupTime: string;
          legStatus: string;
          paid: number;
        }>();
      if (!fee)
        return Response.json(
          { error: 'This fee is not assigned to your driver account.' },
          { status: 404 },
        );
      if (fee.status !== 'due' || fee.legStatus !== 'accepted')
        return Response.json(
          { error: 'Only an unpaid accepted trip can be voided.' },
          { status: 409 },
        );
      if (Number(fee.paid) > 0)
        return Response.json(
          { error: 'A payment is already recorded for this trip fee.' },
          { status: 409 },
        );
      const current = dublinNow();
      if (
        fee.serviceDate > current.date ||
        (fee.serviceDate === current.date && fee.pickupTime > current.time)
      )
        return Response.json(
          { error: 'The pickup time must pass before this fee can be voided.' },
          { status: 409 },
        );

      const now = Date.now();
      const result = await db
        .prepare(
          `UPDATE fees SET status='void',approved_at=NULL,updated_at=?
       WHERE id=? AND driver_id=? AND status='due'
       AND NOT EXISTS (SELECT 1 FROM payments WHERE fee_id=fees.id)`,
        )
        .bind(now, fee.id, actor.id)
        .run();
      if (!result.meta.changes)
        return Response.json(
          { error: 'This fee changed before it could be voided.' },
          { status: 409 },
        );

      await db.batch([
        db
          .prepare(
            "UPDATE trip_legs SET status='unattended',updated_at=? WHERE id=? AND status='accepted'",
          )
          .bind(now, fee.tripLegId),
        db
          .prepare(
            "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Trip fee voided',?,'delivered',?)",
          )
          .bind(
            fee.parentId,
            fee.tripId,
            `The driver marked this trip as not run. The ${Number(fee.amount).toFixed(2)} EUR fee is no longer due.`,
            now,
          ),
        db
          .prepare(
            "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'fee',?,'voided',?,?)",
          )
          .bind(
            actor.id,
            fee.id,
            JSON.stringify({ tripId: fee.tripId, amount: fee.amount }),
            now,
          ),
      ]);

      const legRows = await db
        .prepare('SELECT status FROM trip_legs WHERE trip_id=?')
        .bind(fee.tripId)
        .all<{ status: string }>();
      const statuses = legRows.results.map((row) => row.status);
      const aggregate =
        statuses.length && statuses.every((status) => status === 'completed')
          ? 'completed'
          : statuses.length && statuses.every((status) => status === 'accepted')
            ? 'accepted'
            : statuses.includes('unattended')
              ? 'unattended'
              : statuses.includes('declined')
                ? 'declined'
                : 'awaiting';
      await db
        .prepare('UPDATE trips SET status=?,updated_at=? WHERE id=?')
        .bind(aggregate, now, fee.tripId)
        .run();
      return Response.json({ ok: true, status: 'void', balance: 0 });
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAppUser(['driver', 'admin'], request);
    const body = (await request.json()) as {
      parentId?: number;
      driverId?: number;
      amount?: number;
      note?: string;
    };
    const parentId = Number(body.parentId);
    const driverId = actor.role === 'admin' ? Number(body.driverId) : actor.id;
    const amountInCents = Math.round(Number(body.amount) * 100);
    if (
      !Number.isSafeInteger(parentId) ||
      parentId <= 0 ||
      !Number.isSafeInteger(driverId) ||
      driverId <= 0 ||
      !Number.isSafeInteger(amountInCents) ||
      amountInCents <= 0
    )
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
    return await env.DB.transaction(async (db) => {
      // Lock first, then read balances in a fresh statement after any wait.
      const locked = await db
        .prepare(
          "SELECT id FROM fees WHERE parent_id=? AND driver_id=? AND status IN ('due','part_paid') ORDER BY id FOR UPDATE",
        )
        .bind(parentId, driverId)
        .all<{ id: number }>();
      const outstanding = await db
        .prepare(
          `SELECT f.id, f.trip_id AS tripId, f.parent_id AS parentId,
       f.child_id AS childId, f.amount, f.service_date AS serviceDate,
       COALESCE((SELECT SUM(amount) FROM payments WHERE fee_id=f.id),0) AS paid
       FROM fees f
       WHERE f.id = ANY(?::bigint[])
       ORDER BY f.service_date, f.id`,
        )
        .bind(locked.results.map((fee) => fee.id))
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
          db
            .prepare(
              'INSERT INTO payments (trip_id,fee_id,child_id,parent_id,received_by_driver_id,amount,received_at,note) VALUES (?,?,?,?,?,?,?,?)',
            )
            .bind(
              fee.tripId,
              fee.id,
              fee.childId,
              fee.parentId,
              driverId,
              allocated,
              now,
              body.note?.trim() || null,
            ),
          db
            .prepare('UPDATE fees SET status=?,updated_at=? WHERE id=?')
            .bind(nextStatus, now, fee.id),
          db
            .prepare(
              "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'fee',?,'payment_received',?,?)",
            )
            .bind(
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
        db
          .prepare(
            "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Payment received',?,'delivered',?)",
          )
          .bind(
            parentId,
            firstFee.tripId,
            `${(amountInCents / 100).toFixed(2)} EUR was recorded against your outstanding trip fees.`,
            now,
          ),
      );
      await db.batch(statements);
      return Response.json({
        received: amountInCents / 100,
        balance: (totalDueInCents - amountInCents) / 100,
        allocations,
      });
    });
  } catch (error) {
    return jsonError(error);
  }
}
