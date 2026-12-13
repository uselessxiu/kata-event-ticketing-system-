ALTER TABLE `bookings` ADD `expired` integer;--> statement-breakpoint
-- Free bookings made before this change were left waiting for a payment that cannot happen.
UPDATE `bookings` SET `status` = 'paid' WHERE `status` = 'confirmed' AND `total_price` = 0;
