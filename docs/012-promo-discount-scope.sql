-- Safest default: existing vouchers discount the package only, never extras.
alter table promos add column if not exists discount_applies_to text not null default 'package'
  check (discount_applies_to in ('package', 'order'));
