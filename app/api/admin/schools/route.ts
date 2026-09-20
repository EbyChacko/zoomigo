import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function POST(request: Request) {
  try {
    const admin = await requireAppUser(['admin']);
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
