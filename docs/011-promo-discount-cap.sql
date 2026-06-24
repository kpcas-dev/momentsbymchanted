-- Percentage promos may cap their calculated discount (for example, 20% up to PHP 300).
alter table promos add column if not exists discount_cap numeric(12,2) check (discount_cap > 0);
