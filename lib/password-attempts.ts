import { env } from '@/lib/cloudflare-workers-shim';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

// Reserve an attempt before verification so simultaneous requests share one budget.
export async function reservePasswordAttempt(email: string) {
  const now = Date.now();
  const expiresBefore = now - WINDOW_MS;
  const result = await env.DB.prepare(
    `INSERT INTO login_attempts (email, attempt_count, window_started_at, locked_until)
     VALUES (?, 1, ?, NULL)
     ON CONFLICT(email) DO UPDATE SET
       attempt_count=CASE WHEN login_attempts.window_started_at<=? THEN 1 ELSE login_attempts.attempt_count+1 END,
       window_started_at=CASE WHEN login_attempts.window_started_at<=? THEN excluded.window_started_at ELSE login_attempts.window_started_at END,
       locked_until=NULL
     WHERE (login_attempts.locked_until IS NULL OR login_attempts.locked_until<=?)
       AND (login_attempts.window_started_at<=? OR login_attempts.attempt_count<?)
     RETURNING attempt_count`,
  )
    .bind(
      email,
      now,
      expiresBefore,
      expiresBefore,
      now,
      expiresBefore,
      MAX_ATTEMPTS,
    )
    .first();
  return Boolean(result);
}
