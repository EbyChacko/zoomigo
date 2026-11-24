import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    await requireAppUser(['admin']);
    const result = await env.DB.prepare(
      'SELECT id, email, full_name AS fullName, role, phone, address, eircode, active, approval_status AS approvalStatus, email_verified_at AS emailVerifiedAt FROM users WHERE active=1 ORDER BY created_at DESC, id DESC',
    ).all();
    return Response.json(result.results);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAppUser(['admin'], request);
    const body = (await request.json()) as { userId?: number };
    const userId = Number(body.userId);
    if (!userId)
      return Response.json(
        { error: 'Choose an account to remove.' },
        { status: 400 },
      );
    if (userId === admin.id)
      return Response.json(
        { error: 'The signed-in administrator account cannot be removed.' },
        { status: 409 },
      );

    const account = await env.DB.prepare(
      'SELECT id,full_name AS fullName,role FROM users WHERE id=? AND active=1',
    )
      .bind(userId)
      .first<{ id: number; fullName: string; role: string }>();
    if (!account)
      return Response.json({ error: 'Account not found.' }, { status: 404 });
    if (account.role === 'admin')
      return Response.json(
        { error: 'Administrator accounts cannot be removed here.' },
        { status: 409 },
      );

    const currentDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Dublin',
    }).format(new Date());
    const activeTrips = await env.DB.prepare(
      `SELECT COUNT(DISTINCT t.id) AS count FROM trips t
       LEFT JOIN trip_legs tl ON tl.trip_id=t.id
       WHERE t.service_date>=?
       AND (t.parent_id=? OR tl.assigned_driver_id=?)
       AND tl.status IN ('awaiting','accepted')`,
    )
      .bind(currentDate, userId, userId)
      .first<{ count: number }>();
    if (Number(activeTrips?.count ?? 0) > 0)
      return Response.json(
        {
          error:
            'This account has active bookings. Cancel or transfer them before removing the account.',
        },
        { status: 409 },
      );

    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET active=0 WHERE id=?').bind(userId),
      env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(userId),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'user',?,'removed',?,?)",
      ).bind(
        admin.id,
        userId,
        JSON.stringify({ fullName: account.fullName, role: account.role }),
        now,
      ),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAppUser(['admin'], request);
    const body = (await request.json()) as {
      userId?: number;
      role?: string;
      fullName?: string;
      phone?: string;
      address?: string;
      eircode?: string;
      active?: boolean;
    };
    if (
      !body.userId ||
      !['admin', 'driver', 'parent'].includes(body.role ?? '')
    )
      return Response.json(
        { error: 'Choose a valid account type.' },
        { status: 400 },
      );
    const now = Date.now();
    const result = await env.DB.prepare(
      "UPDATE users SET role = ?, full_name = COALESCE(?, full_name), phone = ?, address = ?, eircode = ?, active = COALESCE(?, active), approval_status = CASE WHEN ? = 1 THEN 'approved' ELSE approval_status END WHERE id = ?",
    )
      .bind(
        body.role,
        body.fullName?.trim() || null,
        body.phone?.trim() || null,
        body.address?.trim() || null,
        body.eircode?.trim().toUpperCase() || null,
        body.active === undefined ? null : body.active ? 1 : 0,
        body.active ? 1 : 0,
        body.userId,
      )
      .run();
    if (!result.meta.changes)
      return Response.json({ error: 'Account not found.' }, { status: 404 });
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO notifications (user_id, channel, title, body, status, created_at) VALUES (?, 'in_app', 'Account details updated', 'An administrator updated your Zoomigo account.', 'delivered', ?)",
      ).bind(body.userId, now),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id, entity_type, entity_id, action, details_json, created_at) VALUES (?, 'user', ?, 'updated', ?, ?)",
      ).bind(admin.id, body.userId, JSON.stringify({ role: body.role }), now),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
