import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';
import { expireUnattendedTrips } from '@/lib/trip-lifecycle';
import { correctUnattendedTrip } from '@/lib/admin-trip-corrections';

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

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireAppUser(['parent', 'driver', 'admin'], request);
    await expireUnattendedTrips();
    const tripId = Number((await params).id);
    if (!tripId)
      return Response.json({ error: 'Invalid booking.' }, { status: 400 });

    const adminRemove =
      actor.role === 'admin' &&
      new URL(request.url).searchParams.get('adminRemove') === 'true';
    if (adminRemove) {
      const trip = await env.DB.prepare(
        `SELECT t.id,t.service_date AS serviceDate,p.full_name AS parentName,
         STRING_AGG(DISTINCT c.first_name, ', ') AS childNames
         FROM trips t JOIN users p ON p.id=t.parent_id
         LEFT JOIN trip_children tc ON tc.trip_id=t.id
         LEFT JOIN children c ON c.id=tc.child_id
         WHERE t.id=? GROUP BY t.id,p.id`,
      )
        .bind(tripId)
        .first<{
          id: number;
          serviceDate: string;
          parentName: string;
          childNames: string | null;
        }>();
      if (!trip)
        return Response.json({ error: 'Trip not found.' }, { status: 404 });
      const payment = await env.DB.prepare(
        'SELECT COUNT(*) AS count FROM payments WHERE trip_id=?',
      )
        .bind(tripId)
        .first<{ count: number }>();
      if (Number(payment?.count ?? 0) > 0)
        return Response.json(
          {
            error:
              'This trip has payment history and cannot be removed. Void or correct the payment record first.',
          },
          { status: 409 },
        );
      const now = Date.now();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM notifications WHERE trip_id=?').bind(
          tripId,
        ),
        env.DB.prepare('DELETE FROM trip_transfers WHERE trip_id=?').bind(
          tripId,
        ),
        env.DB.prepare('DELETE FROM fees WHERE trip_id=?').bind(tripId),
        env.DB.prepare('DELETE FROM trip_legs WHERE trip_id=?').bind(tripId),
        env.DB.prepare('DELETE FROM trip_children WHERE trip_id=?').bind(
          tripId,
        ),
        env.DB.prepare(
          "DELETE FROM audit_events WHERE entity_type='trip' AND entity_id=?",
        ).bind(tripId),
        env.DB.prepare('DELETE FROM trips WHERE id=?').bind(tripId),
        env.DB.prepare(
          "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'trip',?,'admin_removed',?,?)",
        ).bind(
          actor.id,
          tripId,
          JSON.stringify({
            serviceDate: trip.serviceDate,
            parentName: trip.parentName,
            childNames: trip.childNames,
          }),
          now,
        ),
      ]);
      return Response.json({ ok: true, removed: true });
    }

    const trip = await env.DB.prepare(
      `SELECT id,parent_id AS parentId,status,service_date AS serviceDate
       FROM trips WHERE id=?`,
    )
      .bind(tripId)
      .first<{
        id: number;
        parentId: number;
        status: string;
        serviceDate: string;
      }>();
    if (!trip || trip.parentId !== actor.id)
      return Response.json(
        { error: 'You can only cancel a booking you created.' },
        { status: 403 },
      );
    if (
      ['accepted', 'completed', 'unattended', 'cancelled', 'closed'].includes(
        trip.status,
      )
    )
      return Response.json(
        { error: 'This booking can no longer be cancelled.' },
        { status: 409 },
      );

    const legs = await env.DB.prepare(
      'SELECT status,pickup_time AS pickupTime FROM trip_legs WHERE trip_id=? ORDER BY pickup_time',
    )
      .bind(tripId)
      .all<{ status: string; pickupTime: string }>();
    if (
      legs.results.some((leg) =>
        ['accepted', 'completed', 'unattended', 'cancelled'].includes(
          leg.status,
        ),
      )
    )
      return Response.json(
        {
          error: 'An accepted or closed trip cannot be cancelled.',
        },
        { status: 409 },
      );
    const current = dublinNow();
    const firstPickupTime = legs.results[0]?.pickupTime;
    if (
      trip.serviceDate < current.date ||
      (trip.serviceDate === current.date &&
        firstPickupTime &&
        firstPickupTime <= current.time)
    )
      return Response.json(
        {
          error:
            'The first pickup time has passed, so this booking cannot be cancelled.',
        },
        { status: 409 },
      );

    const payment = await env.DB.prepare(
      'SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE trip_id=?',
    )
      .bind(tripId)
      .first<{ paid: number }>();
    if (Number(payment?.paid ?? 0) > 0)
      return Response.json(
        {
          error:
            'This booking has a recorded payment. Contact the administrator before cancelling it.',
        },
        { status: 409 },
      );

    const assignedDrivers = await env.DB.prepare(
      'SELECT DISTINCT assigned_driver_id AS driverId FROM trip_legs WHERE trip_id=? AND assigned_driver_id IS NOT NULL',
    )
      .bind(tripId)
      .all<{ driverId: number }>();
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE trips SET status='cancelled',updated_at=? WHERE id=?",
      ).bind(now, tripId),
      env.DB.prepare(
        "UPDATE trip_legs SET status='cancelled',updated_at=? WHERE trip_id=?",
      ).bind(now, tripId),
      env.DB.prepare(
        "UPDATE fees SET status='void',approved_at=NULL,updated_at=? WHERE trip_id=?",
      ).bind(now, tripId),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'trip',?,'cancelled',?,?)",
      ).bind(
        actor.id,
        tripId,
        JSON.stringify({ serviceDate: trip.serviceDate }),
        now,
      ),
      ...assignedDrivers.results.map(({ driverId }) =>
        env.DB.prepare(
          "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Booking cancelled','The parent cancelled this school trip. No fee is due.','delivered',?)",
        ).bind(driverId, tripId, now),
      ),
    ]);
    return Response.json({ ok: true, status: 'cancelled' });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireAppUser(undefined, request);
    await expireUnattendedTrips();
    const tripId = Number((await params).id);
    const body = (await request.json()) as Record<string, unknown>;
    const now = Date.now();
    if (!tripId)
      return Response.json({ error: 'Invalid trip.' }, { status: 400 });
    if (body.action === 'correct_unattended') {
      if (actor.role !== 'admin')
        return Response.json(
          { error: 'Administrator access required.' },
          { status: 403 },
        );
      const { legDirection, status } = body;
      if (
        (legDirection !== 'school' && legDirection !== 'home') ||
        status !== 'accepted'
      )
        return Response.json(
          { error: 'Choose a trip direction to confirm.' },
          { status: 400 },
        );
      return await correctUnattendedTrip(tripId, legDirection, actor.id);
    }
    const requestedDirection =
      typeof body.direction === 'string' ? body.direction : '';
    if (['school', 'home', 'both'].includes(requestedDirection)) {
      const ownedQuery =
        actor.role === 'admin'
          ? 'SELECT id, parent_id AS parentId, price_per_child_per_leg AS price, service_date AS serviceDate, direction, pickup_time AS pickupTime, return_time AS returnTime, (SELECT child_id FROM trip_children WHERE trip_id=trips.id LIMIT 1) AS childId FROM trips WHERE id=?'
          : 'SELECT id, parent_id AS parentId, price_per_child_per_leg AS price, service_date AS serviceDate, direction, pickup_time AS pickupTime, return_time AS returnTime, (SELECT child_id FROM trip_children WHERE trip_id=trips.id LIMIT 1) AS childId FROM trips WHERE id=? AND parent_id=?';
      const owned = await env.DB.prepare(ownedQuery)
        .bind(...(actor.role === 'admin' ? [tripId] : [tripId, actor.id]))
        .first<{
          id: number;
          parentId: number;
          price: number;
          serviceDate: string;
          direction: string;
          pickupTime: string;
          returnTime: string | null;
          childId: number;
        }>();
      if (!owned)
        return Response.json({ error: 'Trip not found.' }, { status: 404 });
      const currentLegs = await env.DB.prepare(
        'SELECT direction,status FROM trip_legs WHERE trip_id=?',
      )
        .bind(tripId)
        .all<{ direction: string; status: string }>();
      const lockedDirections = currentLegs.results
        .filter((leg) =>
          ['accepted', 'completed', 'unattended', 'cancelled'].includes(
            leg.status,
          ),
        )
        .map((leg) => leg.direction);
      const schoolLocked = lockedDirections.includes('school');
      const homeLocked = lockedDirections.includes('home');
      const direction = requestedDirection,
        schoolDriverId = Number(body.schoolDriverId) || null,
        homeDriverId = Number(body.homeDriverId) || null,
        childIds = Array.isArray(body.childIds)
          ? body.childIds.map(Number).filter(Boolean)
          : [];
      if (
        childIds.length !== 1 ||
        (direction !== 'home' && !schoolDriverId) ||
        (direction !== 'school' && !homeDriverId)
      )
        return Response.json(
          { error: 'Choose one child and a driver for each trip direction.' },
          { status: 400 },
        );
      const driverIds = [
        !schoolLocked ? schoolDriverId : null,
        !homeLocked ? homeDriverId : null,
      ].filter((id): id is number => Boolean(id));
      if (driverIds.length) {
        const availableDrivers = await env.DB.prepare(
          `SELECT COUNT(*) AS count FROM users WHERE id IN (${driverIds.map(() => '?').join(',')}) AND active=1 AND (role='admin' OR (role='driver' AND approval_status='approved'))`,
        )
          .bind(...driverIds)
          .first<{ count: number }>();
        if (Number(availableDrivers?.count ?? 0) !== new Set(driverIds).size)
          return Response.json(
            { error: 'Choose an available approved driver.' },
            { status: 400 },
          );
      }
      const child = await env.DB.prepare(
        `SELECT c.id, c.school_id AS schoolId,
         COALESCE(c.home_address,p.address) AS homeAddress,
         COALESCE(c.home_eircode,p.eircode) AS homeEircode,
         s.address AS schoolAddress, s.eircode AS schoolEircode
         FROM children c JOIN users p ON p.id=c.parent_id JOIN schools s ON s.id=c.school_id
         WHERE c.id=? AND c.parent_id=? AND c.active=1`,
      )
        .bind(childIds[0], owned.parentId)
        .first<{
          id: number;
          schoolId: number;
          homeAddress: string;
          homeEircode: string;
          schoolAddress: string;
          schoolEircode: string;
        }>();
      if (!child)
        return Response.json(
          { error: 'Choose a child from this parent account.' },
          { status: 403 },
        );
      const serviceDate =
        typeof body.serviceDate === 'string' ? body.serviceDate : '';
      const requestedLegs =
        direction === 'both' ? ['school', 'home'] : [direction];
      if (
        lockedDirections.length &&
        (serviceDate !== owned.serviceDate ||
          child.id !== owned.childId ||
          direction !== owned.direction)
      )
        return Response.json(
          {
            error:
              'The child, date and direction cannot change after a driver accepts a trip.',
          },
          { status: 409 },
        );
      if (
        lockedDirections.length &&
        requestedLegs.every((leg) => lockedDirections.includes(leg))
      )
        return Response.json(
          { error: 'Accepted trips can no longer be edited.' },
          { status: 409 },
        );
      const duplicate = await env.DB.prepare(
        `SELECT t.id FROM trip_children tc
         JOIN trips t ON t.id=tc.trip_id JOIN trip_legs tl ON tl.trip_id=t.id
         WHERE tc.child_id=? AND t.service_date=? AND t.id!=?
         AND tl.status NOT IN ('declined','cancelled')
         LIMIT 1`,
      )
        .bind(child.id, serviceDate, tripId)
        .first<{ id: number }>();
      if (duplicate)
        return Response.json(
          { error: 'This child already has another booking on this date.' },
          { status: 409 },
        );
      const total = Number(owned.price) * requestedLegs.length;
      const nextPickupTime = schoolLocked
        ? owned.pickupTime
        : body.pickupTime || body.returnTime;
      const nextReturnTime = homeLocked
        ? owned.returnTime
        : body.returnTime || null;
      const resetStatements = [
        env.DB.prepare(
          "UPDATE trips SET school_id=?,service_date=?,pickup_time=?,return_time=?,direction=?,pickup_address=?,pickup_eircode=?,child_count=1,total_price=?,status='awaiting',assigned_driver_id=?,updated_at=? WHERE id=?",
        ).bind(
          child.schoolId,
          serviceDate,
          nextPickupTime,
          nextReturnTime,
          direction,
          child.homeAddress,
          child.homeEircode,
          total,
          schoolDriverId || homeDriverId,
          now,
          tripId,
        ),
      ];
      if (lockedDirections.length) {
        for (const editableDirection of requestedLegs.filter(
          (leg) => !lockedDirections.includes(leg),
        )) {
          resetStatements.push(
            env.DB.prepare(
              'DELETE FROM fees WHERE trip_id=? AND direction=?',
            ).bind(tripId, editableDirection),
            env.DB.prepare(
              'DELETE FROM trip_legs WHERE trip_id=? AND direction=?',
            ).bind(tripId, editableDirection),
          );
        }
      } else {
        resetStatements.push(
          env.DB.prepare('DELETE FROM fees WHERE trip_id=?').bind(tripId),
          env.DB.prepare('DELETE FROM trip_legs WHERE trip_id=?').bind(tripId),
          env.DB.prepare('DELETE FROM trip_children WHERE trip_id=?').bind(
            tripId,
          ),
        );
      }
      await env.DB.batch(resetStatements);
      const legs = [];
      if (!lockedDirections.length)
        for (const childId of childIds)
          legs.push(
            env.DB.prepare(
              'INSERT INTO trip_children (trip_id,child_id) VALUES (?,?)',
            ).bind(tripId, childId),
          );
      if (direction !== 'home' && !schoolLocked)
        legs.push(
          env.DB.prepare(
            "INSERT INTO trip_legs (trip_id,direction,pickup_time,pickup_address,pickup_eircode,destination_address,destination_eircode,assigned_driver_id,status,updated_at) VALUES (?,'school',?,?,?,?,?,?,'awaiting',?)",
          ).bind(
            tripId,
            body.pickupTime,
            child.homeAddress,
            child.homeEircode,
            child.schoolAddress,
            child.schoolEircode,
            schoolDriverId,
            now,
          ),
          env.DB.prepare(
            `INSERT INTO fees (trip_id,trip_leg_id,parent_id,child_id,driver_id,service_date,direction,amount,status,created_at,updated_at)
             SELECT ?,id,?,?,?,?,?,?,'awaiting_approval',?,? FROM trip_legs WHERE trip_id=? AND direction='school'`,
          ).bind(
            tripId,
            owned.parentId,
            child.id,
            schoolDriverId,
            serviceDate,
            'school',
            owned.price,
            now,
            now,
            tripId,
          ),
        );
      if (direction !== 'school' && !homeLocked)
        legs.push(
          env.DB.prepare(
            "INSERT INTO trip_legs (trip_id,direction,pickup_time,pickup_address,pickup_eircode,destination_address,destination_eircode,assigned_driver_id,status,updated_at) VALUES (?,'home',?,?,?,?,?,?,'awaiting',?)",
          ).bind(
            tripId,
            body.returnTime,
            child.schoolAddress,
            child.schoolEircode,
            child.homeAddress,
            child.homeEircode,
            homeDriverId,
            now,
          ),
          env.DB.prepare(
            `INSERT INTO fees (trip_id,trip_leg_id,parent_id,child_id,driver_id,service_date,direction,amount,status,created_at,updated_at)
             SELECT ?,id,?,?,?,?,?,?,'awaiting_approval',?,? FROM trip_legs WHERE trip_id=? AND direction='home'`,
          ).bind(
            tripId,
            owned.parentId,
            child.id,
            homeDriverId,
            serviceDate,
            'home',
            owned.price,
            now,
            now,
            tripId,
          ),
        );
      if (legs.length) await env.DB.batch(legs);
      const assignments = [
        direction !== 'home' && !schoolLocked
          ? { driverId: schoolDriverId, direction: 'to-school' }
          : null,
        direction !== 'school' && !homeLocked
          ? { driverId: homeDriverId, direction: 'to-home' }
          : null,
      ].filter((item): item is { driverId: number; direction: string } =>
        Boolean(item?.driverId),
      );
      if (assignments.length)
        await env.DB.batch(
          assignments.map((assignment) =>
            env.DB.prepare(
              "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app',?,?, 'delivered',?)",
            ).bind(
              assignment.driverId,
              tripId,
              `Updated ${assignment.direction} trip`,
              'A parent changed this booking. Please review and approve it again.',
              now,
            ),
          ),
        );
      return Response.json({ ok: true, status: 'awaiting' });
    }
    if (!['driver', 'admin'].includes(actor.role))
      return Response.json({ error: 'Not allowed.' }, { status: 403 });
    const action = typeof body.action === 'string' ? body.action : '',
      legDirection =
        typeof body.legDirection === 'string' ? body.legDirection : '';
    if (
      ['accept', 'decline', 'complete'].includes(action) &&
      ['school', 'home'].includes(legDirection)
    ) {
      const status =
        action === 'accept'
          ? 'accepted'
          : action === 'decline'
            ? 'declined'
            : 'completed';
      const expectedStatus = action === 'complete' ? 'accepted' : 'awaiting';
      const predicate =
        'trip_id=? AND direction=? AND status=? AND assigned_driver_id=?';
      const statement = env.DB.prepare(
        `UPDATE trip_legs SET status=?,updated_at=? WHERE ${predicate}`,
      );
      const result = await statement
        .bind(status, now, tripId, legDirection, expectedStatus, actor.id)
        .run();
      if (!result.meta.changes) {
        const current = await env.DB.prepare(
          'SELECT status FROM trip_legs WHERE trip_id=? AND direction=?',
        )
          .bind(tripId, legDirection)
          .first<{ status: string }>();
        return Response.json(
          {
            error:
              current?.status === 'unattended'
                ? 'This request passed its pickup time and is now unattended. No fee was charged.'
                : 'Trip leg was already changed.',
          },
          { status: 409 },
        );
      }
      if (action === 'accept')
        await env.DB.prepare(
          `UPDATE fees SET driver_id=(SELECT assigned_driver_id FROM trip_legs WHERE trip_id=? AND direction=?), status='due', approved_at=?, updated_at=?
           WHERE trip_id=? AND direction=?`,
        )
          .bind(tripId, legDirection, now, now, tripId, legDirection)
          .run();
      if (action === 'decline')
        await env.DB.prepare(
          "UPDATE fees SET status='void', updated_at=? WHERE trip_id=? AND direction=?",
        )
          .bind(now, tripId, legDirection)
          .run();
    } else if (action === 'transfer') {
      if (action === 'transfer' && !['driver', 'admin'].includes(actor.role))
        return Response.json(
          { error: 'Only the assigned driver can transfer this trip.' },
          { status: 403 },
        );
      const target = Number(body.targetDriverId);
      if (!target || !['school', 'home'].includes(legDirection))
        return Response.json(
          { error: 'Choose a driver and trip direction.' },
          { status: 400 },
        );
      const availableDriver = await env.DB.prepare(
        "SELECT id FROM users WHERE id=? AND active=1 AND (role='admin' OR (role='driver' AND approval_status='approved'))",
      )
        .bind(target)
        .first();
      if (!availableDriver)
        return Response.json(
          { error: 'Choose an active approved driver.' },
          { status: 400 },
        );
      await env.DB.transaction(async (db) => {
        const fees = await db
          .prepare(
            'SELECT f.id FROM fees f JOIN trip_legs tl ON tl.id=f.trip_leg_id WHERE f.trip_id=? AND f.direction=? AND tl.assigned_driver_id=? FOR UPDATE OF f',
          )
          .bind(tripId, legDirection, actor.id)
          .all<{ id: number }>();
        const payment = await db
          .prepare(
            'SELECT 1 FROM payments WHERE fee_id=ANY(?::bigint[]) LIMIT 1',
          )
          .bind(fees.results.map((fee) => fee.id))
          .first();
        if (payment)
          throw Response.json(
            { error: 'A trip with a recorded payment cannot be transferred.' },
            { status: 409 },
          );
        const transferResult = await db
          .prepare(
            `UPDATE trip_legs SET assigned_driver_id=?,status='awaiting',updated_at=?
               WHERE trip_id=? AND direction=? AND status IN ('awaiting','accepted','declined') AND assigned_driver_id=? AND assigned_driver_id!=?`,
          )
          .bind(target, now, tripId, legDirection, actor.id, target)
          .run();
        if (!transferResult.meta.changes)
          throw Response.json(
            {
              error:
                'Only the assigned driver can transfer this trip to a different driver.',
            },
            { status: 409 },
          );
        await db
          .prepare(
            "UPDATE fees SET driver_id=?,status='awaiting_approval',approved_at=NULL,updated_at=? WHERE trip_id=? AND direction=?",
          )
          .bind(target, now, tripId, legDirection)
          .run();
        await db
          .prepare(
            "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Transferred trip needs approval','A trip was transferred to you. Please review and accept if available.','delivered',?)",
          )
          .bind(target, tripId, now)
          .run();
      });
    } else return Response.json({ error: 'Invalid action.' }, { status: 400 });
    const trip = await env.DB.prepare(
      'SELECT parent_id AS parentId FROM trips WHERE id=?',
    )
      .bind(tripId)
      .first<{ parentId: number }>();
    const legRows = await env.DB.prepare(
      'SELECT status FROM trip_legs WHERE trip_id=?',
    )
      .bind(tripId)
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
              : ['transfer', 'reassign'].includes(action)
                ? 'transferred'
                : 'awaiting';
    await env.DB.prepare('UPDATE trips SET status=?, updated_at=? WHERE id=?')
      .bind(aggregate, now, tripId)
      .run();
    const notificationStatus =
      {
        accept: 'confirmed',
        complete: 'completed',
        decline: 'unavailable',
        transfer: 'transferred',
        reassign: 'awaiting driver confirmation',
      }[action] || aggregate;
    if (trip?.parentId)
      await env.DB.prepare(
        "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Trip status updated',?,'delivered',?)",
      )
        .bind(
          trip.parentId,
          tripId,
          `Your ${legDirection === 'school' ? 'to-school' : 'to-home'} trip is now ${notificationStatus}.`,
          now,
        )
        .run();
    await env.DB.prepare(
      "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'trip',?,?,?,?)",
    )
      .bind(
        actor.id,
        tripId,
        action,
        JSON.stringify({
          legDirection,
          targetDriverId: body.targetDriverId || null,
        }),
        now,
      )
      .run();
    await env.DB.prepare(
      "UPDATE notifications SET status='read',read_at=? WHERE user_id=? AND trip_id=? AND status!='read'",
    )
      .bind(now, actor.id, tripId)
      .run();
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
