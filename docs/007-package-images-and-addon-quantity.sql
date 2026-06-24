-- Package card images are stored in the configured upload bucket under packages/.
-- Run this once in the Supabase SQL Editor for databases created before this change.

alter table packages add column if not exists image_url text;
alter table packages add column if not exists image_path text;

-- order_items already stores quantity. POS now records the cashier-selected add-on quantity
-- (for example, multiple Extra Print copies) instead of always saving one.
