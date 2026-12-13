CREATE TABLE `counters` (
	`name` text PRIMARY KEY NOT NULL,
	`value` integer NOT NULL
);
--> statement-breakpoint
DROP INDEX `tickets_booking_seat_idx`;--> statement-breakpoint
-- Bookings used to have one ticket per seat. Keep the first, which now admits the whole booking,
-- and remember it as used if any of them had been.
UPDATE `tickets` SET `checked_in_at` = (SELECT min(`t`.`checked_in_at`) FROM `tickets` AS `t` WHERE `t`.`booking_id` = `tickets`.`booking_id`);--> statement-breakpoint
DELETE FROM `tickets` WHERE `seat` > (SELECT min(`t`.`seat`) FROM `tickets` AS `t` WHERE `t`.`booking_id` = `tickets`.`booking_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tickets_booking_id_unique` ON `tickets` (`booking_id`);--> statement-breakpoint
ALTER TABLE `tickets` DROP COLUMN `seat`;--> statement-breakpoint
ALTER TABLE `events` ADD `event_number` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `events_event_number_unique` ON `events` (`event_number`);--> statement-breakpoint
-- Events that already exist get their IDs in the order they were created.
UPDATE `events` SET `event_number` = 1000 + (SELECT count(*) FROM `events` AS `earlier` WHERE `earlier`.rowid <= `events`.rowid);--> statement-breakpoint
INSERT INTO `counters` (`name`, `value`) SELECT 'event', max(`event_number`) FROM `events` HAVING count(*) > 0;
