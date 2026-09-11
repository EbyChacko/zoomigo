import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { jsonError, requireAppUser } from '@/lib/server-auth';
import { ensureDemoData } from '@/lib/seed';

export async function GET() {
  try {
    const identity = await getChatGPTUser();
    if (!identity)
      return Response.json({ status: 'signed_out' }, { status: 401 });
    const count = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM users',
    ).first<{ count: number }>();
    if (Number(count?.count ?? 0) === 0) {
      const admin = await requireAppUser();
      await ensureDemoData(admin.id);
      return Response.json({ ...admin, status: 'approved' });
    }
    const user = await env.DB.prepare(
      'SELECT id, email, full_name AS fullName, role, phone, address, eircode, active, approval_status AS approvalStatus, email_verified_at AS emailVerifiedAt FROM users WHERE lower(email) = lower(?)',
    )
      .bind(identity.email)
      .first<Record<string, unknown>>();
    if (!user)
      return Response.json({
        status: 'not_registered',
        email: identity.email,
        fullName: identity.fullName ?? identity.email,
      });
    if (user.role === 'admin' && user.active)
      await ensureDemoData(Number(user.id));
    return Response.json({ ...user, status: user.approvalStatus });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAppUser();
    const body = (await request.json()) as {
      fullName?: string;
      phone?: string;
      address?: string;
      eircode?: string;
    };
    const fullName = body.fullName?.trim();
    if (!fullName)
      return Response.json(
        { error: 'Your name is required.' },
        { status: 400 },
      );
    await env.DB.prepare(
      'UPDATE users SET full_name = ?, phone = ?, address = ?, eircode = ? WHERE id = ?',
    )
      .bind(
        fullName,
        body.phone?.trim() || null,
        body.address?.trim() || null,
        body.eircode?.trim().toUpperCase() || null,
        user.id,
      )
      .run();
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
