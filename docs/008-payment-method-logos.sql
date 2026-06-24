-- Run after 007-package-images-and-addon-quantity.sql on existing databases.
-- Logos are stored in the configured upload bucket under payment-methods/.

alter table payment_methods add column if not exists logo_url text;
alter table payment_methods add column if not exists logo_path text;
