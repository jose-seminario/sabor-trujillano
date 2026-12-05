-- Sabor Trujillano: Audit Fixes (Unbounded Open Fiados + Customer Rename Sync)

-- 1. Generated boolean column for active unpaid fiados (never truncated by history limits)
alter table public.orders
  add column is_fiado_open boolean generated always as (
    kitchen_status = 'entregado'
    and payment_status = 'fiado'
    and amount_paid < (unit_price * quantity)
  ) stored;

create index orders_is_fiado_open_idx
  on public.orders (customer_id, delivery_date)
  where is_fiado_open = true;

-- 2. Propagate customer name changes to orders and credit_payments automatically
create or replace function public.sync_customer_name_on_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    update public.orders
    set customer_name = new.name
    where customer_id = new.id;

    update public.credit_payments
    set customer_name = new.name
    where customer_id = new.id;
  end if;

  return new;
end;
$$;

create trigger sync_customer_name_after_update
  after update of name on public.customers
  for each row
  execute function public.sync_customer_name_on_update();
