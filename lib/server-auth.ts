import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';

export type AppRole = 'admin' | 'driver' | 'parent';
export type AppUser = {
  id: number;
  email: string;
  fullName: string;
  role: AppRole;
  active: number;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  phone?: string | null;
  address?: string | null;
  eircode?: string | null;
  emailVerifiedAt?: number | null;
};

export async function requireAppUser(allowed?: AppRole[]): Promise<AppUser> {
  const identity = await getChatGPTUser();
  if (!identity) throw new Response('Authentication required', { status: 401 });

  let record = await env.DB.prepare(
    'SELECT id, email, full_name AS fullName, role, phone, address, eircode, active, approval_status AS approvalStatus, email_verified_at AS emailVerifiedAt FROM users WHERE lower(email) = lower(?)',
  )
    .bind(identity.email)
    .first<AppUser>();

  if (!record) {
    const count = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM users',
    ).first<{ count: number }>();
    if (Number(count?.count ?? 0) === 0) {
      const now = Date.now();
      const inserted = await env.DB.prepare(
        "INSERT INTO users (auth_user_id, email, full_name, role, active, approval_status, created_at) VALUES (?, ?, ?, 'admin', 1, 'approved', ?) RETURNING id, email, full_name AS fullName, role, active, approval_status AS approvalStatus",
      )
        .bind(
          identity.userId,
          identity.email,
          identity.fullName ?? identity.email,
          now,
        )
        .first<AppUser>();
      record = inserted;
    }
  }

  if (!record)
    throw new Response('Your SchoolRun account has not been created.', {
      status: 403,
    });
  if (!record.active || record.approvalStatus !== 'approved')
    throw new Response('Your account is awaiting administrator approval.', {
      status: 403,
    });
  if (allowed && !allowed.includes(record.role))
    throw new Response('You do not have permission for this action.', {
      status: 403,
    });
  return record;
}

export function jsonError(error: unknown) {
  if (error instanceof Response) return error;
  console.error(error);
  return Response.json({ error: 'Unexpected server error' }, { status: 500 });
}
