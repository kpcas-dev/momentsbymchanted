-- Package recipes and atomic stock consumption for Moments by Mchanted.
-- Run after supabase-schema.sql in the Supabase SQL Editor.

create table if not exists package_inventory_requirements (
  id uuid primary key default uuid_generate_v4(),
  package_id uuid not null references packages(id),
  inventory_item_id uuid not null references inventory_items(id),
  quantity_required numeric(12,2) not null check (quantity_required > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique(package_id, inventory_item_id)
);

create index if not exists package_inventory_requirements_package_idx
  on package_inventory_requirements(package_id);

-- Locks every stock item before changing it. If one item is short, Postgres raises an error and rolls the function back.
create or replace function consume_package_inventory(
  p_package_id uuid,
  p_order_id uuid,
  p_actor_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  requirement record;
  available_quantity numeric(12,2);
begin
  for requirement in
    select inventory_item_id, quantity_required
    from package_inventory_requirements
    where package_id = p_package_id
  loop
    select quantity into available_quantity
    from inventory_items
    where id = requirement.inventory_item_id
      and is_active = true
    for update;

    if available_quantity is null then
      raise exception 'Inventory item % is inactive or missing', requirement.inventory_item_id;
    end if;
    if available_quantity < requirement.quantity_required then
      raise exception 'Insufficient stock for inventory item %', requirement.inventory_item_id;
    end if;
  end loop;

  if not found then
    raise exception 'Package % has no inventory recipe', p_package_id;
  end if;

  for requirement in
    select inventory_item_id, quantity_required
    from package_inventory_requirements
    where package_id = p_package_id
  loop
    update inventory_items
    set quantity = quantity - requirement.quantity_required
    where id = requirement.inventory_item_id;

    insert into inventory_movements (
      inventory_item_id, movement_type, quantity, notes, created_by
    ) values (
      requirement.inventory_item_id,
      'stock_out',
      -requirement.quantity_required,
      'Consumed by POS order ' || p_order_id::text,
      p_actor_id
    );
  end loop;
end;
$$;

revoke all on function consume_package_inventory(uuid, uuid, uuid) from public;
grant execute on function consume_package_inventory(uuid, uuid, uuid) to service_role;
