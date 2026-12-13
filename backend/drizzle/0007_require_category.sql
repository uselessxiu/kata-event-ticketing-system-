-- Every event now needs a category; older ones without get "Other".
UPDATE `events` SET `category` = 'Other' WHERE `category` IS NULL OR trim(`category`) = '';
