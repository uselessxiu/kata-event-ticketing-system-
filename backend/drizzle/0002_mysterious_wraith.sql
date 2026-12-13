CREATE TABLE `email_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`purpose` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `email_tokens_user_idx` ON `email_tokens` (`user_id`);--> statement-breakpoint
CREATE TABLE `revoked_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tickets` (
	`code` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`seat` integer NOT NULL,
	`checked_in_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tickets_booking_seat_idx` ON `tickets` (`booking_id`,`seat`);--> statement-breakpoint
ALTER TABLE `users` ADD `email_verified` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `token_version` integer;--> statement-breakpoint
-- Accounts that existed before confirmation was introduced are not locked out.
UPDATE `users` SET `email_verified` = 1;
