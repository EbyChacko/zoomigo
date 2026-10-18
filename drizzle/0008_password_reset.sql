CREATE TABLE `password_reset_challenges` (
  `email` text PRIMARY KEY NOT NULL,
  `code_hash` text NOT NULL,
  `expires_at` integer NOT NULL,
  `resend_available_at` integer NOT NULL,
  `attempt_count` integer DEFAULT 0 NOT NULL,
  `max_attempts` integer DEFAULT 5 NOT NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_password_reset_expiry` ON `password_reset_challenges` (`expires_at`);
--> statement-breakpoint
PRAGMA optimize;
