import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function POST(request: Request) {
  try {
    const admin = await requireAppUser(['admin'], request);
    const body = (await request.json()) as {
      schoolId?: number;
      price?: number;
    };
    const schoolId = Number(body.schoolId) || null;
    const price = Number(body.price);
    if (!price || price <= 0)
      return Response.json({ error: 'Enter a valid fare.' }, { status: 400 });
    const now = Date.now();
    await env.DB.batch([
      schoolId
        ? env.DB.prepare(
            'UPDATE pricing_rules SET active=0 WHERE school_id=? AND parent_id IS NULL',
          ).bind(schoolId)
        : env.DB.prepare(
            'UPDATE pricing_rules SET active=0 WHERE school_id IS NULL AND parent_id IS NULL',
          ),
      env.DB.prepare(
        'INSERT INTO pricing_rules (school_id,parent_id,price_per_child_per_leg,effective_from,active,created_by,created_at) VALUES (?,NULL,?,?,1,?,?)',
      ).bind(
        schoolId,
        price,
        new Date(now).toISOString().slice(0, 10),
        admin.id,
        now,
      ),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'pricing',?,'updated',?,?)",
      ).bind(
        admin.id,
        schoolId ?? 0,
        JSON.stringify({ pricePerChildPerLeg: price }),
        now,
      ),
    ]);
    return Response.json({ ok: true, price });
  } catch (error) {
    return jsonError(error);
  }
}
