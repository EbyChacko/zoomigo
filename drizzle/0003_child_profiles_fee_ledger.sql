ALTER TABLE `children` ADD `full_name` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `nickname` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `gender` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `age` integer;
--> statement-breakpoint
ALTER TABLE `children` ADD `class_name` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `school_name` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `school_address` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `school_eircode` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `school_opens_at` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `school_closes_at` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `home_address` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `home_eircode` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `photo_key` text;
--> statement-breakpoint
ALTER TABLE `children` ADD `photo_content_type` text;
--> statement-breakpoint
UPDATE `children`
SET `full_name` = trim(`first_name` || ' ' || `last_name`),
    `school_name` = (SELECT `name` FROM `schools` WHERE `schools`.`id` = `children`.`school_id`),
    `school_address` = (SELECT `address` FROM `schools` WHERE `schools`.`id` = `children`.`school_id`),
    `school_eircode` = (SELECT `eircode` FROM `schools` WHERE `schools`.`id` = `children`.`school_id`),
    `school_opens_at` = (SELECT `opens_at` FROM `schools` WHERE `schools`.`id` = `children`.`school_id`),
    `school_closes_at` = (SELECT `closes_at` FROM `schools` WHERE `schools`.`id` = `children`.`school_id`),
    `home_address` = (SELECT `address` FROM `users` WHERE `users`.`id` = `children`.`parent_id`),
    `home_eircode` = (SELECT `eircode` FROM `users` WHERE `users`.`id` = `children`.`parent_id`);
--> statement-breakpoint
ALTER TABLE `trip_legs` ADD `pickup_address` text;
--> statement-breakpoint
ALTER TABLE `trip_legs` ADD `pickup_eircode` text;
--> statement-breakpoint
ALTER TABLE `trip_legs` ADD `destination_address` text;
--> statement-breakpoint
ALTER TABLE `trip_legs` ADD `destination_eircode` text;
--> statement-breakpoint
CREATE TABLE `fees` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `trip_id` integer NOT NULL REFERENCES `trips`(`id`),
  `trip_leg_id` integer NOT NULL REFERENCES `trip_legs`(`id`),
  `parent_id` integer NOT NULL REFERENCES `users`(`id`),
  `child_id` integer NOT NULL REFERENCES `children`(`id`),
  `driver_id` integer REFERENCES `users`(`id`),
  `service_date` text NOT NULL,
  `direction` text NOT NULL,
  `amount` real NOT NULL,
  `status` text DEFAULT 'awaiting_approval' NOT NULL,
  `approved_at` integer,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_fees_trip_leg` ON `fees` (`trip_leg_id`);
--> statement-breakpoint
CREATE INDEX `idx_fees_parent_date` ON `fees` (`parent_id`,`service_date`);
--> statement-breakpoint
CREATE INDEX `idx_fees_driver_status` ON `fees` (`driver_id`,`status`);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_fees_child_date_direction_active` ON `fees` (`child_id`,`service_date`,`direction`) WHERE `status` <> 'void';
--> statement-breakpoint
INSERT INTO `fees` (`trip_id`,`trip_leg_id`,`parent_id`,`child_id`,`driver_id`,`service_date`,`direction`,`amount`,`status`,`approved_at`,`created_at`,`updated_at`)
SELECT t.id, l.id, t.parent_id, MIN(tc.child_id), l.assigned_driver_id, t.service_date, l.direction,
       t.price_per_child_per_leg * t.child_count,
       CASE l.status WHEN 'accepted' THEN 'due' WHEN 'completed' THEN 'due' WHEN 'declined' THEN 'void' ELSE 'awaiting_approval' END,
       CASE WHEN l.status IN ('accepted','completed') THEN l.updated_at ELSE NULL END,
       t.created_at, l.updated_at
FROM `trips` t
JOIN `trip_legs` l ON l.trip_id = t.id
JOIN `trip_children` tc ON tc.trip_id = t.id
GROUP BY l.id;
--> statement-breakpoint
ALTER TABLE `payments` ADD `fee_id` integer REFERENCES `fees`(`id`);
--> statement-breakpoint
ALTER TABLE `payments` ADD `child_id` integer REFERENCES `children`(`id`);
--> statement-breakpoint
CREATE INDEX `idx_payments_fee` ON `payments` (`fee_id`);
