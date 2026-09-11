CREATE TABLE `trip_legs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`trip_id` integer NOT NULL,
	`direction` text NOT NULL,
	`pickup_time` text NOT NULL,
	`assigned_driver_id` integer,
	`status` text DEFAULT 'awaiting' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assigned_driver_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_trip_legs_direction` ON `trip_legs` (`trip_id`,`direction`);--> statement-breakpoint
CREATE INDEX `idx_trip_legs_driver_status` ON `trip_legs` (`assigned_driver_id`,`status`);--> statement-breakpoint
INSERT INTO `trip_legs` (`trip_id`, `direction`, `pickup_time`, `assigned_driver_id`, `status`, `updated_at`)
SELECT `id`, 'school', `pickup_time`, `assigned_driver_id`, CASE WHEN `status` = 'transferred' THEN 'awaiting' WHEN `status` = 'closed' THEN 'completed' ELSE `status` END, `updated_at`
FROM `trips` WHERE `direction` IN ('school', 'both');--> statement-breakpoint
INSERT INTO `trip_legs` (`trip_id`, `direction`, `pickup_time`, `assigned_driver_id`, `status`, `updated_at`)
SELECT `id`, 'home', COALESCE(`return_time`, `pickup_time`), `assigned_driver_id`, CASE WHEN `status` = 'transferred' THEN 'awaiting' WHEN `status` = 'closed' THEN 'completed' ELSE `status` END, `updated_at`
FROM `trips` WHERE `direction` IN ('home', 'both');--> statement-breakpoint
ALTER TABLE `users` ADD `approval_status` text DEFAULT 'approved' NOT NULL;
--> statement-breakpoint
PRAGMA optimize;
