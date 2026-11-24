import { env } from '@/lib/cloudflare-workers-shim';
import { getAppUser, jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    const user = await getAppUser();
    if (!user) return Response.json({ status: 'signed_out' }, { status: 401 });
    return Response.json({ ...user, status: user.approvalStatus });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAppUser(undefined, request);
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
