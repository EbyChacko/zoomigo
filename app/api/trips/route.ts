import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

const tripSelect = `SELECT t.id, t.service_date AS serviceDate, t.pickup_time AS time, t.return_time AS returnTime, t.direction, t.pickup_address AS address, t.pickup_eircode AS eircode, t.status, t.total_price AS total, s.name AS school, p.full_name AS parent,
COALESCE((SELECT SUM(amount) FROM payments WHERE trip_id=t.id),0) AS paid,
GROUP_CONCAT(DISTINCT c.first_name) AS childNames,
MAX(CASE WHEN l.direction='school' THEN l.assigned_driver_id END) AS schoolDriverId,
MAX(CASE WHEN l.direction='home' THEN l.assigned_driver_id END) AS homeDriverId,
MAX(CASE WHEN l.direction='school' THEN ds.full_name END) AS schoolDriver,
MAX(CASE WHEN l.direction='home' THEN dh.full_name END) AS homeDriver,
MAX(CASE WHEN l.direction='school' THEN l.status END) AS schoolStatus,
MAX(CASE WHEN l.direction='home' THEN l.status END) AS homeStatus
FROM trips t JOIN schools s ON s.id=t.school_id JOIN users p ON p.id=t.parent_id
LEFT JOIN trip_children tc ON tc.trip_id=t.id LEFT JOIN children c ON c.id=tc.child_id
LEFT JOIN trip_legs l ON l.trip_id=t.id LEFT JOIN users ds ON ds.id=CASE WHEN l.direction='school' THEN l.assigned_driver_id END LEFT JOIN users dh ON dh.id=CASE WHEN l.direction='home' THEN l.assigned_driver_id END`;

export async function GET() {
  try {
    const user = await requireAppUser();
    const predicate =
      user.role === 'admin'
        ? '1=1'
        : user.role === 'driver'
          ? 'EXISTS (SELECT 1 FROM trip_legs dl WHERE dl.trip_id=t.id AND dl.assigned_driver_id=?)'
          : 't.parent_id=?';
    const query = `${tripSelect} WHERE ${predicate} GROUP BY t.id ORDER BY t.service_date, t.pickup_time`;
    const result =
      user.role === 'admin'
        ? await env.DB.prepare(query).all()
        : await env.DB.prepare(query).bind(user.id).all();
    return Response.json(
      result.results.map((row: Record<string, unknown>) => {
        const schoolStatus = String(row.schoolStatus ?? '');
        const homeStatus = String(row.homeStatus ?? '');
        const legStatuses = [schoolStatus, homeStatus].filter(Boolean);
        const aggregateStatus =
          legStatuses.length &&
          legStatuses.every((status) => status === 'completed')
            ? 'completed'
            : legStatuses.length &&
                legStatuses.every((status) => status === 'accepted')
              ? 'accepted'
              : legStatuses.includes('declined')
                ? 'declined'
                : row.status;
        const driverLabel = [row.schoolDriver, row.homeDriver]
          .filter(Boolean)
          .filter((name, index, names) => names.indexOf(name) === index)
          .join(' / ');
        return {
          ...row,
          status: aggregateStatus,
          driver: driverLabel || 'Awaiting driver',
          children: String(row.childNames ?? '')
            .split(',')
            .filter(Boolean),
          shortDate: new Intl.DateTimeFormat('en-IE', {
            day: 'numeric',
            month: 'short',
          }).format(new Date(`${row.serviceDate}T12:00:00`)),
          date: row.serviceDate,
        };
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const parent = await requireAppUser(['parent', 'driver', 'admin']);
    const body = (await request.json()) as {
      parentId?: number;
      schoolId?: number;
      childIds?: number[];
      direction?: string;
      serviceDate?: string;
      pickupTime?: string;
      returnTime?: string;
      pickupAddress?: string;
      pickupEircode?: string;
      schoolDriverId?: number;
      homeDriverId?: number;
    };
    const ownerId = parent.role === 'admin' ? Number(body.parentId) : parent.id;
    const schoolId = Number(body.schoolId),
      childIds = (body.childIds ?? []).map(Number),
      direction = body.direction ?? '',
      serviceDate = body.serviceDate ?? '';
    if (
      !ownerId ||
      !schoolId ||
      !childIds.length ||
      !['school', 'home', 'both'].includes(direction) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) ||
      !body.pickupTime ||
      !body.pickupAddress ||
      !body.pickupEircode
    )
      return Response.json(
        { error: 'Complete all required trip details.' },
        { status: 400 },
      );
    if (parent.role !== 'admin') {
      const ownedChildren = await env.DB.prepare(
        `SELECT COUNT(*) AS count FROM children WHERE parent_id=? AND id IN (${childIds.map(() => '?').join(',')})`,
      )
        .bind(ownerId, ...childIds)
        .first<{ count: number }>();
      if (Number(ownedChildren?.count ?? 0) !== childIds.length)
        return Response.json(
          { error: 'Choose children from your own account.' },
          { status: 403 },
        );
    }
    const pricing = await env.DB.prepare(
      'SELECT price_per_child_per_leg AS price FROM pricing_rules WHERE active=1 AND (school_id=? OR school_id IS NULL) AND (parent_id=? OR parent_id IS NULL) ORDER BY parent_id IS NOT NULL DESC, school_id IS NOT NULL DESC LIMIT 1',
    )
      .bind(schoolId, ownerId)
      .first<{ price: number }>();
    if (!pricing)
      return Response.json(
        { error: 'No active pricing rule.' },
        { status: 409 },
      );
    const now = Date.now(),
      total = pricing.price * childIds.length * (direction === 'both' ? 2 : 1),
      closesAt =
        new Date(
          `${serviceDate}T${body.returnTime || body.pickupTime}:00+01:00`,
        ).getTime() +
        90 * 60 * 1000;
    const trip = await env.DB.prepare(
      "INSERT INTO trips (parent_id,school_id,service_date,pickup_time,return_time,direction,pickup_address,pickup_eircode,child_count,price_per_child_per_leg,total_price,status,assigned_driver_id,closes_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,'awaiting',?,?,?,?) RETURNING id",
    )
      .bind(
        ownerId,
        schoolId,
        serviceDate,
        body.pickupTime,
        body.returnTime || null,
        direction,
        body.pickupAddress.trim(),
        body.pickupEircode.trim().toUpperCase(),
        childIds.length,
        pricing.price,
        total,
        body.schoolDriverId || body.homeDriverId || null,
        closesAt,
        now,
        now,
      )
      .first<{ id: number }>();
    if (!trip) throw new Error('Trip insert failed');
    const statements = childIds.map((id) =>
      env.DB.prepare(
        'INSERT INTO trip_children (trip_id,child_id) VALUES (?,?)',
      ).bind(trip.id, id),
    );
    if (direction !== 'home')
      statements.push(
        env.DB.prepare(
          "INSERT INTO trip_legs (trip_id,direction,pickup_time,assigned_driver_id,status,updated_at) VALUES (?,'school',?,?,'awaiting',?)",
        ).bind(trip.id, body.pickupTime, body.schoolDriverId || null, now),
      );
    if (direction !== 'school')
      statements.push(
        env.DB.prepare(
          "INSERT INTO trip_legs (trip_id,direction,pickup_time,assigned_driver_id,status,updated_at) VALUES (?,'home',?,?,'awaiting',?)",
        ).bind(
          trip.id,
          body.returnTime || body.pickupTime,
          body.homeDriverId || body.schoolDriverId || null,
          now,
        ),
      );
    await env.DB.batch(statements);
    await notifyAssignedDrivers(trip.id, [
      body.schoolDriverId,
      body.homeDriverId,
    ]);
    return Response.json(
      { id: trip.id, total, status: 'awaiting' },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}

async function notifyAssignedDrivers(
  tripId: number,
  ids: (number | undefined)[],
) {
  const now = Date.now(),
    unique = [...new Set(ids.filter(Boolean).map(Number))];
  if (unique.length)
    await env.DB.batch(
      unique.map((id) =>
        env.DB.prepare(
          "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'whatsapp_simulated','Trip approval needed','A new or updated school trip is waiting for your approval.','delivered',?)",
        ).bind(id, tripId, now),
      ),
    );
}
