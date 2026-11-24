import { env } from '@/lib/cloudflare-workers-shim';
import { cookies } from 'next/headers';
import { createSessionToken, hashSessionToken } from '@/lib/password-auth';

type AppRole = 'admin' | 'driver' | 'parent';
type AppUser = {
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

export const SESSION_COOKIE = '__Host-zoomigo_session';
const SESSION_SECONDS = 60 * 60 * 24 * 30;

const userSelect = `SELECT u.id, u.email, u.full_name AS fullName, u.role,
u.phone, u.address, u.eircode, u.active,
u.approval_status AS approvalStatus, u.email_verified_at AS emailVerifiedAt
FROM sessions s JOIN users u ON u.id = s.user_id
WHERE s.token_hash = ? AND s.expires_at > ?`;

export async function getAppUser(): Promise<AppUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = await hashSessionToken(token);
  return env.DB.prepare(userSelect)
    .bind(tokenHash, Date.now())
    .first<AppUser>();
}

export function requireTrustedOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const trusted = [
    new URL(request.url).origin,
    process.env.ZOOMIGO_APP_ORIGIN,
    'https://zoomigo.vercel.app',
  ];
  if (
    origin
      ? !trusted.includes(origin)
      : request.headers.get('sec-fetch-site') === 'cross-site'
  )
    throw new Response('Invalid request origin.', { status: 403 });
}

export async function requireAppUser(
  allowed?: AppRole[],
  request?: Request,
): Promise<AppUser> {
  if (request) requireTrustedOrigin(request);
  const record = await getAppUser();
  if (!record) throw new Response('Authentication required', { status: 401 });
  if (!record.active || record.approvalStatus !== 'approved')
    throw new Response('Admin Approval needed, contact admin.', {
      status: 403,
    });
  if (allowed && !allowed.includes(record.role))
    throw new Response('You do not have permission for this action.', {
      status: 403,
    });
  return record;
}

export async function createSession(userId: number) {
  const token = createSessionToken();
  const tokenHash = await hashSessionToken(token);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare(
      'INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
    ).bind(userId, tokenHash, now + SESSION_SECONDS * 1000, now),
  ]);
  return token;
}

export function sessionCookie(token: string) {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

export function jsonError(error: unknown) {
  if (error instanceof Response) return error;
  console.error(error);
  return Response.json({ error: 'Unexpected server error' }, { status: 500 });
}
