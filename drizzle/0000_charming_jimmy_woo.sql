CREATE TABLE `audit_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_user_id` integer NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` integer NOT NULL,
	`action` text NOT NULL,
	`details_json` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_audit_entity` ON `audit_events` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_actor` ON `audit_events` (`actor_user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `children` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`parent_id` integer NOT NULL,
	`school_id` integer NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`notes` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_children_parent` ON `children` (`parent_id`);--> statement-breakpoint
CREATE INDEX `idx_children_school` ON `children` (`school_id`);--> statement-breakpoint
CREATE TABLE `driver_availability` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`driver_id` integer NOT NULL,
	`service_date` text NOT NULL,
	`available_from` text NOT NULL,
	`available_until` text NOT NULL,
	`available` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`driver_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_driver_availability_slot` ON `driver_availability` (`driver_id`,`service_date`);--> statement-breakpoint
CREATE INDEX `idx_driver_availability_date` ON `driver_availability` (`service_date`,`available`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`trip_id` integer,
	`channel` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`created_at` integer NOT NULL,
	`read_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_notifications_user_status` ON `notifications` (`user_id`,`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`trip_id` integer NOT NULL,
	`parent_id` integer NOT NULL,
	`received_by_driver_id` integer NOT NULL,
	`amount` real NOT NULL,
	`received_at` integer NOT NULL,
	`note` text,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`parent_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`received_by_driver_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_payments_trip` ON `payments` (`trip_id`);--> statement-breakpoint
CREATE INDEX `idx_payments_parent` ON `payments` (`parent_id`,`received_at`);--> statement-breakpoint
CREATE TABLE `pricing_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`school_id` integer,
	`parent_id` integer,
	`price_per_child_per_leg` real NOT NULL,
	`effective_from` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`parent_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_pricing_school_parent_active` ON `pricing_rules` (`school_id`,`parent_id`,`active`);--> statement-breakpoint
CREATE TABLE `school_memberships` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`school_id` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_school_membership_unique` ON `school_memberships` (`user_id`,`school_id`);--> statement-breakpoint
CREATE INDEX `idx_school_memberships_school` ON `school_memberships` (`school_id`);--> statement-breakpoint
CREATE TABLE `schools` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`address` text NOT NULL,
	`eircode` text NOT NULL,
	`timezone` text DEFAULT 'Europe/Dublin' NOT NULL,
	`opens_at` text NOT NULL,
	`closes_at` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_schools_name` ON `schools` (`name`);--> statement-breakpoint
CREATE TABLE `trip_children` (
	`trip_id` integer NOT NULL,
	`child_id` integer NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`child_id`) REFERENCES `children`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_trip_children_unique` ON `trip_children` (`trip_id`,`child_id`);--> statement-breakpoint
CREATE INDEX `idx_trip_children_child` ON `trip_children` (`child_id`);--> statement-breakpoint
CREATE TABLE `trip_transfers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`trip_id` integer NOT NULL,
	`from_driver_id` integer NOT NULL,
	`to_driver_id` integer,
	`status` text NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`from_driver_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_driver_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_transfers_trip_status` ON `trip_transfers` (`trip_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_transfers_to_driver` ON `trip_transfers` (`to_driver_id`,`status`);--> statement-breakpoint
CREATE TABLE `trips` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`parent_id` integer NOT NULL,
	`school_id` integer NOT NULL,
	`service_date` text NOT NULL,
	`pickup_time` text NOT NULL,
	`return_time` text,
	`direction` text NOT NULL,
	`pickup_address` text NOT NULL,
	`pickup_eircode` text NOT NULL,
	`child_count` integer NOT NULL,
	`price_per_child_per_leg` real NOT NULL,
	`total_price` real NOT NULL,
	`status` text DEFAULT 'awaiting' NOT NULL,
	`assigned_driver_id` integer,
	`closes_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assigned_driver_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_trips_parent_date` ON `trips` (`parent_id`,`service_date`);--> statement-breakpoint
CREATE INDEX `idx_trips_driver_date_status` ON `trips` (`assigned_driver_id`,`service_date`,`status`);--> statement-breakpoint
CREATE INDEX `idx_trips_school_date` ON `trips` (`school_id`,`service_date`);--> statement-breakpoint
CREATE INDEX `idx_trips_open_status` ON `trips` (`status`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`auth_user_id` text,
	`email` text NOT NULL,
	`full_name` text NOT NULL,
	`role` text NOT NULL,
	`phone` text,
	`address` text,
	`eircode` text,
	`active` integer DEFAULT true NOT NULL,
	`created_by` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_users_email` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_users_auth_user_id` ON `users` (`auth_user_id`);--> statement-breakpoint
CREATE INDEX `idx_users_role_active` ON `users` (`role`,`active`);
--> statement-breakpoint
PRAGMA optimize;
