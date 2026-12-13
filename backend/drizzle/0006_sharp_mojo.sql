ALTER TABLE `events` ADD `code` text;--> statement-breakpoint
-- Existing events get a code made from their Event ID.
UPDATE `events` SET `code` = 'EVT-' || coalesce(`event_number`, upper(substr(`id`, 1, 8)));--> statement-breakpoint
CREATE UNIQUE INDEX `events_code_unique` ON `events` (`code`);