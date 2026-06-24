-- Inventory batches preserve purchase costs when suppliers such as Shopee change prices.

create table if not exists inventory_batches (
  id uuid primary key default uuid_generate_v4(),
  inventory_item_id uuid not null references inventory_items(id),
  quantity_received numeric(12,2) not null check (quantity_received > 0),
  quantity_remaining numeric(12,2) not null check (quantity_remaining >= 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  supplier text,
  source_reference text,
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid references users(id)
);
create index if not exists inventory_batches_fifo_idx on inventory_batches(inventory_item_id, received_at) where quantity_remaining > 0;

alter table inventory_movements add column if not exists inventory_batch_id uuid references inventory_batches(id);

-- FIFO consumption: older stock is used first and every batch keeps its own unit cost.
create or replace function consume_package_inventory(p_package_id uuid, p_order_id uuid, p_actor_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare requirement record; batch record; remaining_needed numeric(12,2); take_quantity numeric(12,2);
begin
  for requirement in select inventory_item_id, quantity_required from package_inventory_requirements where package_id = p_package_id loop
    remaining_needed := requirement.quantity_required;
    for batch in select id, quantity_remaining from inventory_batches where inventory_item_id = requirement.inventory_item_id and quantity_remaining > 0 order by received_at, created_at for update loop
      take_quantity := least(remaining_needed, batch.quantity_remaining);
      update inventory_batches set quantity_remaining = quantity_remaining - take_quantity where id = batch.id;
      insert into inventory_movements(inventory_item_id, inventory_batch_id, movement_type, quantity, notes, created_by)
      values(requirement.inventory_item_id, batch.id, 'stock_out', -take_quantity, 'Consumed by POS order ' || p_order_id::text, p_actor_id);
      remaining_needed := remaining_needed - take_quantity;
      exit when remaining_needed <= 0;
    end loop;
    if remaining_needed > 0 then raise exception 'Insufficient batch stock for inventory item %', requirement.inventory_item_id; end if;
    update inventory_items set quantity = quantity - requirement.quantity_required where id = requirement.inventory_item_id;
  end loop;
end;
$$;
revoke all on function consume_package_inventory(uuid, uuid, uuid) from public;
grant execute on function consume_package_inventory(uuid, uuid, uuid) to service_role;
