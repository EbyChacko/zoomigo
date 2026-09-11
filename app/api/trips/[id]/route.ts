import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireAppUser();
    const tripId = Number((await params).id);
    const body = (await request.json()) as Record<string, unknown>;
    const now = Date.now();
    if (!tripId)
      return Response.json({ error: 'Invalid trip.' }, { status: 400 });
    const requestedDirection = String(body.direction || '');
    if (['school', 'home', 'both'].includes(requestedDirection)) {
      const ownedQuery =
        actor.role === 'admin'
          ? 'SELECT id, price_per_child_per_leg AS price FROM trips WHERE id=?'
          : 'SELECT id, price_per_child_per_leg AS price FROM trips WHERE id=? AND parent_id=?';
      const owned = await env.DB.prepare(ownedQuery)
        .bind(...(actor.role === 'admin' ? [tripId] : [tripId, actor.id]))
        .first<{ id: number; price: number }>();
      if (!owned)
        return Response.json({ error: 'Trip not found.' }, { status: 404 });
      const direction = requestedDirection,
        schoolDriverId = Number(body.schoolDriverId) || null,
        homeDriverId = Number(body.homeDriverId) || schoolDriverId,
        childIds = Array.isArray(body.childIds)
          ? body.childIds.map(Number).filter(Boolean)
          : [];
      const childCount = childIds.length || 1;
      const total =
        Number(owned.price) * childCount * (direction === 'both' ? 2 : 1);
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE trips SET pickup_time=?,return_time=?,direction=?,pickup_address=?,pickup_eircode=?,child_count=?,total_price=?,status='awaiting',assigned_driver_id=?,updated_at=? WHERE id=?",
        ).bind(
          body.pickupTime,
          body.returnTime || null,
          direction,
          String(body.pickupAddress),
          String(body.pickupEircode).toUpperCase(),
          childCount,
          total,
          schoolDriverId || homeDriverId,
          now,
          tripId,
        ),
        env.DB.prepare('DELETE FROM trip_legs WHERE trip_id=?').bind(tripId),
        env.DB.prepare('DELETE FROM trip_children WHERE trip_id=?').bind(
          tripId,
        ),
      ]);
      const legs = [];
      for (const childId of childIds)
        legs.push(
          env.DB.prepare(
            'INSERT INTO trip_children (trip_id,child_id) VALUES (?,?)',
          ).bind(tripId, childId),
        );
      if (direction !== 'home')
        legs.push(
          env.DB.prepare(
            "INSERT INTO trip_legs (trip_id,direction,pickup_time,assigned_driver_id,status,updated_at) VALUES (?,'school',?,?,'awaiting',?)",
          ).bind(tripId, body.pickupTime, schoolDriverId, now),
        );
      if (direction !== 'school')
        legs.push(
          env.DB.prepare(
            "INSERT INTO trip_legs (trip_id,direction,pickup_time,assigned_driver_id,status,updated_at) VALUES (?,'home',?,?,'awaiting',?)",
          ).bind(tripId, body.returnTime || body.pickupTime, homeDriverId, now),
        );
      if (legs.length) await env.DB.batch(legs);
      const ids = [...new Set([schoolDriverId, homeDriverId].filter(Boolean))];
      if (ids.length)
        await env.DB.batch(
          ids.map((id) =>
            env.DB.prepare(
              "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'whatsapp_simulated','Updated trip needs approval','A parent changed this booking. Please review it again.','delivered',?)",
            ).bind(id, tripId, now),
          ),
        );
      return Response.json({ ok: true, status: 'awaiting' });
    }
    if (!['driver', 'admin'].includes(actor.role))
      return Response.json({ error: 'Not allowed.' }, { status: 403 });
    const action = String(body.action || ''),
      legDirection = String(body.legDirection || '');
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
      const predicate =
        actor.role === 'admin'
          ? 'trip_id=? AND direction=?'
          : 'trip_id=? AND direction=? AND assigned_driver_id=?';
      const statement = env.DB.prepare(
        `UPDATE trip_legs SET status=?,updated_at=? WHERE ${predicate}`,
      );
      const result =
        actor.role === 'admin'
          ? await statement.bind(status, now, tripId, legDirection).run()
          : await statement
              .bind(status, now, tripId, legDirection, actor.id)
              .run();
      if (!result.meta.changes)
        return Response.json(
          { error: 'Trip leg was already changed.' },
          { status: 409 },
        );
    } else if (['transfer', 'reassign'].includes(action)) {
      const target = Number(body.targetDriverId);
      if (!target || !['school', 'home'].includes(legDirection))
        return Response.json(
          { error: 'Choose a driver and trip direction.' },
          { status: 400 },
        );
      await env.DB.prepare(
        "UPDATE trip_legs SET assigned_driver_id=?,status='awaiting',updated_at=? WHERE trip_id=? AND direction=?",
      )
        .bind(target, now, tripId, legDirection)
        .run();
      await env.DB.prepare(
        "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'whatsapp_simulated','Transferred trip needs approval','A trip was transferred to you. Please review and accept if available.','delivered',?)",
      )
        .bind(target, tripId, now)
        .run();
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
          : statuses.includes('declined')
            ? 'declined'
            : ['transfer', 'reassign'].includes(action)
              ? 'transferred'
              : 'awaiting';
    await env.DB.prepare('UPDATE trips SET status=?, updated_at=? WHERE id=?')
      .bind(aggregate, now, tripId)
      .run();
    if (trip?.parentId)
      await env.DB.prepare(
        "INSERT INTO notifications (user_id,trip_id,channel,title,body,status,created_at) VALUES (?,?,'in_app','Trip status updated',?,'delivered',?)",
      )
        .bind(
          trip.parentId,
          tripId,
          `Your ${legDirection} trip is now ${aggregate}.`,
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
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
