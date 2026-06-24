-- Run after the prior package and payment-method migrations.
-- Lower display_order values appear first in POS.

alter table packages add column if not exists display_order integer not null default 0;
alter table payment_methods add column if not exists display_order integer not null default 0;

with ordered as (
  select id, row_number() over (order by created_at, id) as position
  from packages
)
update packages set display_order = ordered.position from ordered where packages.id = ordered.id;

with ordered as (
  select id, row_number() over (order by created_at, id) as position
  from payment_methods
)
update payment_methods set display_order = ordered.position from ordered where payment_methods.id = ordered.id;
