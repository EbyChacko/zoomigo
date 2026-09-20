import { env } from '@/lib/cloudflare-workers-shim';
import { cookies } from 'next/headers';
import {
  clearSessionCookie,
  jsonError,
  SESSION_COOKIE,
} from '@/lib/server-auth';
import { hashSessionToken } from '@/lib/password-auth';

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (token)
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
        .bind(await hashSessionToken(token))
        .run();
    return Response.json(
      { ok: true },
      {
        headers: {
          'Set-Cookie': clearSessionCookie(),
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
