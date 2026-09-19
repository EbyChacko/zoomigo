ALTER TABLE `children` ADD `date_of_birth` text;
--> statement-breakpoint
CREATE INDEX `idx_trip_legs_status_trip` ON `trip_legs` (`status`,`trip_id`);
--> statement-breakpoint
PRAGMA optimize;
