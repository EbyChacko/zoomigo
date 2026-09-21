import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';
import { expireUnattendedTrips } from '@/lib/trip-lifecycle';

const tripSelect = `SELECT t.id, t.parent_id AS parentId, t.service_date AS serviceDate, t.pickup_time AS time, t.return_time AS returnTime, t.direction, t.pickup_address AS address, t.pickup_eircode AS eircode, t.status, t.total_price AS total, s.name AS school, s.address AS schoolAddress, s.eircode AS schoolEircode, p.full_name AS parent, p.phone AS parentPhone,
COALESCE((SELECT SUM(amount) FROM payments WHERE trip_id=t.id),0) AS paid,
STRING_AGG(DISTINCT c.first_name, ',') AS childNames,
STRING_AGG(DISTINCT c.id::text, ',') AS childIds,
MAX(CASE WHEN l.direction='school' THEN l.assigned_driver_id END) AS schoolDriverId,
MAX(CASE WHEN l.direction='home' THEN l.assigned_driver_id END) AS homeDriverId,
MAX(CASE WHEN l.direction='school' THEN ds.full_name END) AS schoolDriver,
MAX(CASE WHEN l.direction='home' THEN dh.full_name END) AS homeDriver,
MAX(CASE WHEN l.direction='school' THEN l.status END) AS schoolStatus,
MAX(CASE WHEN l.direction='home' THEN l.status END) AS homeStatus,
MAX(CASE WHEN l.direction='school' THEN l.pickup_address END) AS schoolPickupAddress,
MAX(CASE WHEN l.direction='school' THEN l.pickup_eircode END) AS schoolPickupEircode,
MAX(CASE WHEN l.direction='school' THEN l.destination_address END) AS schoolDestinationAddress,
MAX(CASE WHEN l.direction='school' THEN l.destination_eircode END) AS schoolDestinationEircode,
MAX(CASE WHEN l.direction='home' THEN l.pickup_address END) AS homePickupAddress,
MAX(CASE WHEN l.direction='home' THEN l.pickup_eircode END) AS homePickupEircode,
MAX(CASE WHEN l.direction='home' THEN l.destination_address END) AS homeDestinationAddress,
MAX(CASE WHEN l.direction='home' THEN l.destination_eircode END) AS homeDestinationEircode,
(SELECT target.full_name
 FROM audit_events ae
 JOIN users source ON source.id=ae.actor_user_id
 JOIN users target ON target.id=CAST(json_extract(ae.details_json,'$.targetDriverId') AS INTEGER)
 WHERE ae.entity_type='trip' AND ae.entity_id=t.id AND ae.action='transfer'
 AND json_extract(ae.details_json,'$.legDirection')='school'
 ORDER BY ae.created_at DESC LIMIT 1) AS schoolTransferTo,
(SELECT source.full_name FROM audit_events ae JOIN users source ON source.id=ae.actor_user_id
 WHERE ae.entity_type='trip' AND ae.entity_id=t.id AND ae.action='transfer'
 AND json_extract(ae.details_json,'$.legDirection')='school'
 ORDER BY ae.created_at DESC LIMIT 1) AS schoolTransferBy,
(SELECT ae.created_at FROM audit_events ae
 WHERE ae.entity_type='trip' AND ae.entity_id=t.id AND ae.action='transfer'
 AND json_extract(ae.details_json,'$.legDirection')='school'
 ORDER BY ae.created_at DESC LIMIT 1) AS schoolTransferAt,
(SELECT target.full_name
 FROM audit_events ae
 JOIN users source ON source.id=ae.actor_user_id
 JOIN users target ON target.id=CAST(json_extract(ae.details_json,'$.targetDriverId') AS INTEGER)
 WHERE ae.entity_type='trip' AND ae.entity_id=t.id AND ae.action='transfer'
 AND json_extract(ae.details_json,'$.legDirection')='home'
 ORDER BY ae.created_at DESC LIMIT 1) AS homeTransferTo,
(SELECT source.full_name FROM audit_events ae JOIN users source ON source.id=ae.actor_user_id
 WHERE ae.entity_type='trip' AND ae.entity_id=t.id AND ae.action='transfer'
 AND json_extract(ae.details_json,'$.legDirection')='home'
 ORDER BY ae.created_at DESC LIMIT 1) AS homeTransferBy,
(SELECT ae.created_at FROM audit_events ae
 WHERE ae.entity_type='trip' AND ae.entity_id=t.id AND ae.action='transfer'
 AND json_extract(ae.details_json,'$.legDirection')='home'
 ORDER BY ae.created_at DESC LIMIT 1) AS homeTransferAt
FROM trips t JOIN schools s ON s.id=t.school_id JOIN users p ON p.id=t.parent_id
LEFT JOIN trip_children tc ON tc.trip_id=t.id LEFT JOIN children c ON c.id=tc.child_id
LEFT JOIN trip_legs l ON l.trip_id=t.id LEFT JOIN users ds ON ds.id=CASE WHEN l.direction='school' THEN l.assigned_driver_id END LEFT JOIN users dh ON dh.id=CASE WHEN l.direction='home' THEN l.assigned_driver_id END`;

export async function GET() {
  try {
    const user = await requireAppUser();
    await expireUnattendedTrips();
    const predicate =
      user.role === 'admin'
        ? '1=1'
        : user.role === 'driver'
          ? '(t.parent_id=? OR EXISTS (SELECT 1 FROM trip_legs dl WHERE dl.trip_id=t.id AND dl.assigned_driver_id=?))'
          : 't.parent_id=?';
    const query = `${tripSelect} WHERE ${predicate} GROUP BY t.id, s.id, p.id ORDER BY t.service_date, t.pickup_time`;
    const result =
      user.role === 'admin'
        ? await env.DB.prepare(query).all()
        : user.role === 'driver'
          ? await env.DB.prepare(query).bind(user.id, user.id).all()
          : await env.DB.prepare(query).bind(user.id).all();
    return Response.json(
      result.results.map((row: Record<string, unknown>) => {
        const schoolStatus =
          typeof row.schoolStatus === 'string' ? row.schoolStatus : '';
        const homeStatus =
          typeof row.homeStatus === 'string' ? row.homeStatus : '';
        const legStatuses = [schoolStatus, homeStatus].filter(Boolean);
        const aggregateStatus =
          legStatuses.length &&
          legStatuses.every((status) => status === 'cancelled')
            ? 'cancelled'
            : legStatuses.length &&
                legStatuses.every((status) => status === 'completed')
              ? 'completed'
              : legStatuses.length &&
                  legStatuses.every((status) => status === 'accepted')
                ? 'accepted'
                : legStatuses.includes('unattended')
                  ? 'unattended'
                  : legStatuses.includes('declined')
                    ? 'declined'
                    : row.status;
        const driverLabel = [row.schoolDriver, row.homeDriver]
          .filter(Boolean)
          .filter((name, index, names) => names.indexOf(name) === index)
          .join(' / ');
        return {
          ...row,
          schoolMine: Number(row.schoolDriverId) === user.id,
          homeMine: Number(row.homeDriverId) === user.id,
          status: aggregateStatus,
          driver: driverLabel || 'Awaiting driver',
          children: (typeof row.childNames === 'string' ? row.childNames : '')
            .split(',')
            .filter(Boolean),
          childIds: (typeof row.childIds === 'string' ? row.childIds : '')
            .split(',')
            .filter(Boolean)
            .map(Number),
          shortDate: new Intl.DateTimeFormat('en-IE', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }).format(
            new Date(
              `${typeof row.serviceDate === 'string' ? row.serviceDate : ''}T12:00:00`,
            ),
          ),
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
    const childIds = (body.childIds ?? []).map(Number).filter(Boolean),
      direction = body.direction ?? '',
      serviceDate = body.serviceDate ?? '';
    if (
      !ownerId ||
      childIds.length !== 1 ||
      !['school', 'home', 'both'].includes(direction) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) ||
      (direction !== 'home' && !body.pickupTime) ||
      (direction !== 'school' && !body.returnTime) ||
      (direction !== 'home' && !Number(body.schoolDriverId)) ||
      (direction !== 'school' && !Number(body.homeDriverId))
    )
      return Response.json(
        { error: 'Choose one child and complete each trip leg.' },
        { status: 400 },
      );
    const child = await env.DB.prepare(
      `SELECT c.id, c.parent_id AS parentId, c.school_id AS schoolId,
       COALESCE(c.home_address, p.address) AS homeAddress,
       COALESCE(c.home_eircode, p.eircode) AS homeEircode,
       s.address AS schoolAddress, s.eircode AS schoolEircode
       FROM children c JOIN users p ON p.id=c.parent_id JOIN schools s ON s.id=c.school_id
       WHERE c.id=? AND c.active=1`,
    )
      .bind(childIds[0])
      .first<{
        id: number;
        parentId: number;
        schoolId: number;
        homeAddress: string;
        homeEircode: string;
        schoolAddress: string;
        schoolEircode: string;
      }>();
    if (!child || child.parentId !== ownerId)
      return Response.json(
        { error: 'Choose a child from this parent account.' },
        { status: 403 },
      );
    const schoolId = child.schoolId;
    const requestedLegs =
      direction === 'both' ? ['school', 'home'] : [direction];
    const duplicate = await env.DB.prepare(
      `SELECT tl.direction FROM trip_children tc
       JOIN trips t ON t.id=tc.trip_id
       JOIN trip_legs tl ON tl.trip_id=t.id
       WHERE tc.child_id=? AND t.service_date=?
       AND tl.status NOT IN ('declined','cancelled') AND tl.direction IN (${requestedLegs.map(() => '?').join(',')})
       LIMIT 1`,
    )
      .bind(child.id, serviceDate, ...requestedLegs)
      .first<{ direction: string }>();
    if (duplicate)
      return Response.json(
        {
          error: `This child already has a ${duplicate.direction === 'school' ? 'to-school' : 'to-home'} trip on that date.`,
        },
        { status: 409 },
      );

    const driverIds = [body.schoolDriverId, body.homeDriverId]
      .map(Number)
      .filter(Boolean);
    if (driverIds.length) {
      const drivers = await env.DB.prepare(
        `SELECT COUNT(*) AS count FROM users WHERE id IN (${driverIds.map(() => '?').join(',')}) AND active=1 AND (role='admin' OR (role='driver' AND approval_status='approved'))`,
      )
        .bind(...driverIds)
        .first<{ count: number }>();
      if (Number(drivers?.count ?? 0) !== new Set(driverIds).size)
        return Response.json(
          { error: 'Choose an available approved driver.' },
          { status: 400 },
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
      total = pricing.price * requestedLegs.length,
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
        body.pickupTime || body.returnTime,
        body.returnTime || null,
        direction,
        child.homeAddress,
        child.homeEircode,
        1,
        pricing.price,
        total,
        body.schoolDriverId || body.homeDriverId || null,
        closesAt,
        now,
        now,
      )
      .first<{ id: number }>();
    if (!trip) throw new Error('Trip insert failed');
    const statements = [
      env.DB.prepare(
        'INSERT INTO trip_children (trip_id,child_id) VALUES (?,?)',
      ).bind(trip.id, child.id),
    ];
    if (direction !== 'home')
      statements.push(
        env.DB.prepare(
          "INSERT INTO trip_legs (trip_id,direction,pickup_time,pickup_address,pickup_eircode,destination_address,destination_eircode,assigned_driver_id,status,updated_at) VALUES (?,'school',?,?,?,?,?,?,'awaiting',?)",
        ).bind(
          trip.id,
          body.pickupTime,
          child.homeAddress,
          child.homeEircode,
          child.schoolAddress,
          child.schoolEircode,
          body.schoolDriverId || null,
          now,
        ),
        env.DB.prepare(
          `INSERT INTO fees (trip_id,trip_leg_id,parent_id,child_id,driver_id,service_date,direction,amount,status,created_at,updated_at)
           SELECT ?,id,?,?,?,?,? ,?,'awaiting_approval',?,? FROM trip_legs WHERE trip_id=? AND direction='school'`,
        ).bind(
          trip.id,
          ownerId,
          child.id,
          body.schoolDriverId || null,
          serviceDate,
          'school',
          pricing.price,
          now,
          now,
          trip.id,
        ),
      );
    if (direction !== 'school')
      statements.push(
        env.DB.prepare(
          "INSERT INTO trip_legs (trip_id,direction,pickup_time,pickup_address,pickup_eircode,destination_address,destination_eircode,assigned_driver_id,status,updated_at) VALUES (?,'home',?,?,?,?,?,?,'awaiting',?)",
        ).bind(
          trip.id,
          body.returnTime,
          child.schoolAddress,
          child.schoolEircode,
          child.homeAddress,
          child.homeEircode,
          body.homeDriverId || null,
          now,
        ),
        env.DB.prepare(
          `INSERT INTO fees (trip_id,trip_leg_id,parent_id,child_id,driver_id,service_date,direction,amount,status,created_at,updated_at)
           SELECT ?,id,?,?,?,?,? ,?,'awaiting_approval',?,? FROM trip_legs WHERE trip_id=? AND direction='home'`,
        ).bind(
          trip.id,
          ownerId,
          child.id,
          body.homeDriverId || null,
          serviceDate,
          'home',
          pricing.price,
          now,
          now,
          trip.id,
        ),
      );
    await env.DB.batch(statements);
    await notifyAssignedDrivers(trip.id, [
      direction !== 'home'
        ? {
            driverId: body.schoolDriverId,
            direction: 'school',
            pickupTime: body.pickupTime,
          }
        : null,
      direction !== 'school'
        ? {
            driverId: body.homeDriverId,
            direction: 'home',
            pickupTime: body.returnTime,
          }
        : null,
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
  legs: ({
    driverId?: number;
    direction: string;
    pickupTime?: string;
  } | null)[],
) {
  const now = Date.now();
  const assigned = legs.filter(
    (
      leg,
    ): leg is { driverId: number; direction: string; pickupTime?: string } =>
      Boolean(leg?.driverId),
  );
  if (assigned.length)
    await env.DB.batch(
      assigned.map((leg) =>
        env.DB.prepare(
          "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app',?,?,'delivered',?)",
        ).bind(
          leg.driverId,
          tripId,
          `${leg.direction === 'school' ? 'To-school' : 'To-home'} trip approval needed`,
          `A ${leg.direction === 'school' ? 'home to school' : 'school to home'} trip at ${leg.pickupTime} is waiting for your approval.`,
          now,
        ),
      ),
    );
}
