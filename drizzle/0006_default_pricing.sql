INSERT INTO `pricing_rules` (
  `school_id`,
  `parent_id`,
  `price_per_child_per_leg`,
  `effective_from`,
  `active`,
  `created_by`,
  `created_at`
)
SELECT
  NULL,
  NULL,
  5,
  date('now'),
  1,
  `id`,
  CAST(strftime('%s', 'now') AS integer) * 1000
FROM `users`
WHERE `role` = 'admin'
  AND `active` = 1
  AND NOT EXISTS (
    SELECT 1 FROM `pricing_rules` WHERE `active` = 1
  )
ORDER BY `id`
LIMIT 1;
--> statement-breakpoint
PRAGMA optimize;
