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
      'SELECT id, email, full_name AS fullName, role, active, approval_status AS approvalStatus FROM users WHERE lower(email) = lower(?)',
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
