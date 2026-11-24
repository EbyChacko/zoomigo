import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function POST(request: Request) {
  try {
    const admin = await requireAppUser(['admin'], request);
    const body = (await request.json()) as {
      schoolId?: number;
      name?: string;
      address?: string;
      eircode?: string;
      opensAt?: string;
      closesAt?: string;
      price?: number;
    };
    const schoolId = Number(body.schoolId) || 0;
    const name = body.name?.trim() ?? '';
    const address = body.address?.trim() ?? '';
    const eircode = body.eircode?.trim().toUpperCase() ?? '';
    const opensAt = body.opensAt?.trim() ?? '';
    const closesAt = body.closesAt?.trim() ?? '';
    const price = Number(body.price);
    if (
      !name ||
      !address ||
      !eircode ||
      !/^\d{2}:\d{2}$/.test(opensAt) ||
      !/^\d{2}:\d{2}$/.test(closesAt) ||
      !Number.isFinite(price) ||
      price <= 0
    )
      return Response.json(
        {
          error: 'Complete the school details and enter a valid one-way fare.',
        },
        { status: 400 },
      );

    const now = Date.now();
    let savedSchoolId = schoolId;
    if (schoolId) {
      const update = await env.DB.prepare(
        `UPDATE schools SET name=?,address=?,eircode=?,opens_at=?,closes_at=?
         WHERE id=? AND active=1`,
      )
        .bind(name, address, eircode, opensAt, closesAt, schoolId)
        .run();
      if (!update.meta.changes)
        return Response.json({ error: 'School not found.' }, { status: 404 });
    } else {
      const created = await env.DB.prepare(
        `INSERT INTO schools (name,address,eircode,timezone,opens_at,closes_at,active,created_at)
         VALUES (?,?,?,'Europe/Dublin',?,?,1,?) RETURNING id`,
      )
        .bind(name, address, eircode, opensAt, closesAt, now)
        .first<{ id: number }>();
      if (!created) throw new Error('School could not be created.');
      savedSchoolId = created.id;
    }

    await env.DB.batch([
      env.DB.prepare(
        'UPDATE pricing_rules SET active=0 WHERE school_id=? AND parent_id IS NULL',
      ).bind(savedSchoolId),
      env.DB.prepare(
        `INSERT INTO pricing_rules (school_id,parent_id,price_per_child_per_leg,effective_from,active,created_by,created_at)
         VALUES (?,NULL,?,?,1,?,?)`,
      ).bind(
        savedSchoolId,
        price,
        new Date(now).toISOString().slice(0, 10),
        admin.id,
        now,
      ),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'school',?,'updated',?,?)",
      ).bind(
        admin.id,
        savedSchoolId,
        JSON.stringify({ name, oneWayFare: price }),
        now,
      ),
    ]);
    return Response.json({ id: savedSchoolId, price });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAppUser(['admin'], request);
    const body = (await request.json()) as { schoolId?: number };
    const schoolId = Number(body.schoolId);
    if (!schoolId)
      return Response.json(
        { error: 'Choose a school to remove.' },
        { status: 400 },
      );

    const school = await env.DB.prepare(
      'SELECT id,name FROM schools WHERE id=? AND active=1',
    )
      .bind(schoolId)
      .first<{ id: number; name: string }>();
    if (!school)
      return Response.json({ error: 'School not found.' }, { status: 404 });

    const currentDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Dublin',
    }).format(new Date());
    const activeTrips = await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM trips t
       WHERE t.school_id=? AND t.service_date>=?
       AND EXISTS (
         SELECT 1 FROM trip_legs tl WHERE tl.trip_id=t.id
         AND tl.status IN ('awaiting','accepted')
       )`,
    )
      .bind(schoolId, currentDate)
      .first<{ count: number }>();
    if (Number(activeTrips?.count ?? 0) > 0)
      return Response.json(
        {
          error:
            'This school has active bookings. Cancel or complete them before removing the school.',
        },
        { status: 409 },
      );
    const activeChildren = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM children WHERE school_id=? AND active=1',
    )
      .bind(schoolId)
      .first<{ count: number }>();
    if (Number(activeChildren?.count ?? 0) > 0)
      return Response.json(
        {
          error:
            'This school is still used by active child profiles. Move or remove those profiles first.',
        },
        { status: 409 },
      );

    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('UPDATE schools SET active=0 WHERE id=?').bind(schoolId),
      env.DB.prepare(
        'UPDATE pricing_rules SET active=0 WHERE school_id=?',
      ).bind(schoolId),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'school',?,'removed',?,?)",
      ).bind(admin.id, schoolId, JSON.stringify({ name: school.name }), now),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
