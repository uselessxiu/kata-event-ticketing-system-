ALTER TABLE `users` ADD `account_id` integer;--> statement-breakpoint
-- Accounts that already exist get their numbers in the order they joined.
UPDATE `users` SET `account_id` = (CASE `role` WHEN 'organizer' THEN 2370 ELSE 100000 END) + (SELECT count(*) FROM `users` AS `earlier` WHERE `earlier`.`role` = `users`.`role` AND `earlier`.rowid <= `users`.rowid) WHERE `role` IN ('customer', 'organizer');--> statement-breakpoint
CREATE UNIQUE INDEX `users_account_id_unique` ON `users` (`account_id`);