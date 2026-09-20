import { env } from '@/lib/cloudflare-workers-shim';

export async function GET() {
  try {
    await env.DB.prepare('SELECT 1 AS ok').first();
    return Response.json({ ok: true, service: 'zoomigo-api' });
  } catch {
    return Response.json(
      { ok: false, service: 'zoomigo-api' },
      { status: 503 },
    );
  }
}
