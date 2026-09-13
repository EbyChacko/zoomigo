DELETE FROM `notifications`
WHERE `user_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test', 'aoife@schoolrun.test', 'pending.driver@schoolrun.test')
)
OR `trip_id` IN (
  SELECT `id` FROM `trips` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test'
  )
);
--> statement-breakpoint
DELETE FROM `payments`
WHERE `parent_id` IN (SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test')
OR `received_by_driver_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test')
)
OR `trip_id` IN (
  SELECT `id` FROM `trips` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test'
  )
);
--> statement-breakpoint
DELETE FROM `fees`
WHERE `parent_id` IN (SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test')
OR `driver_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test')
)
OR `child_id` IN (
  SELECT `id` FROM `children` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'aoife@schoolrun.test')
  )
);
--> statement-breakpoint
DELETE FROM `trip_transfers`
WHERE `trip_id` IN (
  SELECT `id` FROM `trips` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test'
  )
)
OR `from_driver_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test')
)
OR `to_driver_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test')
);
--> statement-breakpoint
DELETE FROM `trip_children`
WHERE `trip_id` IN (
  SELECT `id` FROM `trips` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test'
  )
)
OR `child_id` IN (
  SELECT `id` FROM `children` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'aoife@schoolrun.test')
  )
);
--> statement-breakpoint
DELETE FROM `trip_legs`
WHERE `trip_id` IN (
  SELECT `id` FROM `trips` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test'
  )
)
OR `assigned_driver_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test')
);
--> statement-breakpoint
DELETE FROM `audit_events`
WHERE `actor_user_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test', 'aoife@schoolrun.test', 'pending.driver@schoolrun.test')
)
OR (`entity_type` = 'trip' AND `entity_id` IN (
  SELECT `id` FROM `trips` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test'
  )
))
OR (`entity_type` = 'child' AND `entity_id` IN (
  SELECT `id` FROM `children` WHERE `parent_id` IN (
    SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'aoife@schoolrun.test')
  )
))
OR (`entity_type` = 'user' AND `entity_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test', 'aoife@schoolrun.test', 'pending.driver@schoolrun.test')
));
--> statement-breakpoint
DELETE FROM `trips`
WHERE `parent_id` IN (SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test');
--> statement-breakpoint
UPDATE `trips`
SET `assigned_driver_id` = NULL, `status` = 'awaiting', `updated_at` = CAST(strftime('%s', 'now') AS integer) * 1000
WHERE `assigned_driver_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test')
);
--> statement-breakpoint
DELETE FROM `children`
WHERE `parent_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'aoife@schoolrun.test')
);
--> statement-breakpoint
DELETE FROM `driver_availability`
WHERE `driver_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test')
);
--> statement-breakpoint
DELETE FROM `pricing_rules`
WHERE `school_id` IN (SELECT `id` FROM `schools` WHERE `name` = 'St. Brigid’s Primary')
OR `parent_id` IN (SELECT `id` FROM `users` WHERE `email` = 'aoife@schoolrun.test');
--> statement-breakpoint
DELETE FROM `school_memberships`
WHERE `user_id` IN (
  SELECT `id` FROM `users` WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test', 'aoife@schoolrun.test', 'pending.driver@schoolrun.test')
);
--> statement-breakpoint
DELETE FROM `users`
WHERE `email` IN ('jamie@schoolrun.test', 'luca@schoolrun.test', 'aoife@schoolrun.test', 'pending.driver@schoolrun.test');
--> statement-breakpoint
DELETE FROM `schools`
WHERE `name` = 'St. Brigid’s Primary'
AND NOT EXISTS (SELECT 1 FROM `children` WHERE `children`.`school_id` = `schools`.`id`)
AND NOT EXISTS (SELECT 1 FROM `trips` WHERE `trips`.`school_id` = `schools`.`id`)
AND NOT EXISTS (SELECT 1 FROM `school_memberships` WHERE `school_memberships`.`school_id` = `schools`.`id`)
AND NOT EXISTS (SELECT 1 FROM `pricing_rules` WHERE `pricing_rules`.`school_id` = `schools`.`id`);
--> statement-breakpoint
PRAGMA optimize;
