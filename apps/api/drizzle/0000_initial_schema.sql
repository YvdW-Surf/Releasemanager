CREATE TABLE `release_environments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`release_id` integer NOT NULL,
	`environment` text NOT NULL,
	`planned_date` text,
	`installed` integer DEFAULT false NOT NULL,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`release_id`) REFERENCES `releases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `release_environments_release_environment_unique` ON `release_environments` (`release_id`,`environment`);--> statement-breakpoint
CREATE INDEX `release_environments_environment_planned_date_idx` ON `release_environments` (`environment`,`planned_date`);--> statement-breakpoint
CREATE TABLE `releases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`application` text NOT NULL,
	`release_type` text DEFAULT 'app' NOT NULL,
	`release_nr` integer NOT NULL,
	`version` text NOT NULL,
	`previous_version` text,
	`description` text,
	`deploy_tag` text,
	`environments_tag` text,
	`changes` text,
	`deployment_steps` text,
	`rollback_info` text,
	`responsible` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`responsible`) REFERENCES `users`(`sub`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "releases_release_type_check" CHECK("releases"."release_type" in ('app', 'infra'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `releases_application_release_nr_unique` ON `releases` (`application`,`release_nr`);--> statement-breakpoint
CREATE UNIQUE INDEX `releases_application_version_unique` ON `releases` (`application`,`version`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`sub` text PRIMARY KEY NOT NULL,
	`preferred_username` text,
	`nickname` text,
	`name` text,
	`email` text,
	`last_login` text
);
