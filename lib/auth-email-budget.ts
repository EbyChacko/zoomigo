import { env } from '@/lib/cloudflare-workers-shim';

const HOUR_MS = 60 * 60 * 1000;
const MAX_SENDS_PER_HOUR = 60;

export async function reserveAuthEmailSend() {
  const windowStart = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  const reserved = await env.DB.prepare(
    `INSERT INTO auth_email_send_budget (window_start, send_count) VALUES (?, 1)
     ON CONFLICT (window_start) DO UPDATE SET send_count=auth_email_send_budget.send_count+1
     WHERE auth_email_send_budget.send_count<? RETURNING send_count`,
  )
    .bind(windowStart, MAX_SENDS_PER_HOUR)
    .first();
  if (!reserved)
    throw Response.json(
      { error: 'Email requests are temporarily limited. Try again later.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(
            Math.ceil((windowStart + HOUR_MS - Date.now()) / 1000),
          ),
        },
      },
    );
}
