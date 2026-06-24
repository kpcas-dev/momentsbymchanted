-- Dynamic add-on prices. Run in Supabase SQL Editor.
alter table public.addons add column if not exists pricing_type text not null default 'fixed'
  check (pricing_type in ('fixed', 'package_percentage'));
alter table public.addons add column if not exists package_price_percentage numeric(8,4);
alter table public.addons add column if not exists round_to_nearest numeric(12,2);

-- Extra Print / Extra Copy is 85% of the selected package amount, rounded to the nearest ₱5.
update public.addons
set pricing_type = 'package_percentage',
    package_price_percentage = 0.85,
    round_to_nearest = 5
where lower(name) in ('extra print', 'extra copy');
