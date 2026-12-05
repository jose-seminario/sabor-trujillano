-- Zack & Medelin: Initial Schema, Indexes, Atomic RPC, RLS & Realtime

-- 1. Helper trigger function for updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Tables
create table public.menu_items (
  id bigint generated always as identity primary key,
  name text not null,
  category text not null default 'desayuno' check (category in ('desayuno', 'almuerzo', 'bebida', 'extra')),
  price numeric(10,2) not null check (price >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customers (
  id bigint generated always as identity primary key,
  name text not null,
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index customers_name_lower_unique_idx
  on public.customers (lower(trim(name)));

create table public.orders (
  id bigint generated always as identity primary key,
  delivery_date date not null,
  customer_id bigint not null references public.customers(id) on delete restrict,
  customer_name text not null,
  menu_item_id bigint references public.menu_items(id) on delete set null,
  item_name text not null,
  item_category text not null default 'desayuno' check (item_category in ('desayuno', 'almuerzo', 'bebida', 'extra')),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity integer not null default 1 check (quantity > 0),
  total_amount numeric(10,2) generated always as (unit_price * quantity) stored,
  amount_paid numeric(10,2) not null default 0 check (amount_paid >= 0),
  note text,
  is_extra boolean not null default false,
  kitchen_status text not null default 'pendiente' check (kitchen_status in ('pendiente', 'listo', 'entregado', 'cancelado')),
  payment_status text not null default 'pendiente' check (payment_status in ('pendiente', 'pagado', 'fiado')),
  payment_method text check (payment_method in ('efectivo', 'transferencia') or payment_method is null),
  created_by text not null default 'zack',
  ready_at timestamptz,
  delivered_at timestamptz,
  paid_date date,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_payments (
  id bigint generated always as identity primary key,
  customer_id bigint not null references public.customers(id) on delete restrict,
  customer_name text not null,
  amount numeric(10,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('efectivo', 'transferencia')),
  reference_note text,
  payment_date date not null,
  recorded_by text not null default 'zack',
  created_at timestamptz not null default now()
);

create table public.expenses (
  id bigint generated always as identity primary key,
  expense_date date not null,
  description text not null,
  category text not null default 'insumos' check (category in ('insumos', 'empaques', 'transporte', 'otros')),
  amount numeric(10,2) not null check (amount > 0),
  payment_method text not null default 'efectivo' check (payment_method in ('efectivo', 'transferencia', 'tarjeta')),
  recorded_by text not null default 'zack',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Indexes on foreign keys and query paths
create index orders_delivery_date_status_idx
  on public.orders (delivery_date, kitchen_status);

create index orders_customer_id_idx
  on public.orders (customer_id);

create index orders_menu_item_id_idx
  on public.orders (menu_item_id);

create index orders_open_fiado_idx
  on public.orders (customer_id, created_at)
  where payment_status = 'fiado' and kitchen_status = 'entregado' and amount_paid < total_amount;

create index orders_paid_date_idx
  on public.orders (paid_date)
  where payment_status = 'pagado' and kitchen_status = 'entregado';

create index credit_payments_customer_id_idx
  on public.credit_payments (customer_id);

create index credit_payments_payment_date_idx
  on public.credit_payments (payment_date desc);

create index expenses_expense_date_idx
  on public.expenses (expense_date desc);

-- 4. updated_at Triggers
create trigger set_menu_items_updated_at
  before update on public.menu_items
  for each row execute function public.set_updated_at();

create trigger set_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

create trigger set_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create trigger set_expenses_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- 5. Atomic Credit (Fiado) Payment Allocation RPC (SECURITY INVOKER respects RLS)
create or replace function public.record_credit_payment(
  p_customer_id bigint,
  p_amount numeric(10,2),
  p_payment_method text,
  p_payment_date date,
  p_reference_note text default null,
  p_recorded_by text default 'zack'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_customer_name text;
  v_open_debt numeric(10,2);
  v_remaining numeric(10,2);
  v_order record;
  v_apply numeric(10,2);
  v_payment public.credit_payments;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto del pago debe ser mayor a 0';
  end if;

  if p_payment_method not in ('efectivo', 'transferencia') then
    raise exception 'Método de pago inválido';
  end if;

  select name into v_customer_name
  from public.customers
  where id = p_customer_id;

  if v_customer_name is null then
    raise exception 'Cliente no encontrado';
  end if;

  -- Lock open fiado orders for this customer to prevent concurrent overpayment
  perform 1
  from public.orders
  where customer_id = p_customer_id
    and payment_status = 'fiado'
    and kitchen_status = 'entregado'
    and amount_paid < total_amount
  for update;

  select coalesce(sum(total_amount - amount_paid), 0)
  into v_open_debt
  from public.orders
  where customer_id = p_customer_id
    and payment_status = 'fiado'
    and kitchen_status = 'entregado'
    and amount_paid < total_amount;

  if v_open_debt <= 0 then
    raise exception 'Este cliente no tiene deuda pendiente';
  end if;

  if p_amount > v_open_debt then
    raise exception 'El monto ($%) supera la deuda actual ($%)', p_amount, v_open_debt;
  end if;

  insert into public.credit_payments (
    customer_id,
    customer_name,
    amount,
    payment_method,
    reference_note,
    payment_date,
    recorded_by
  )
  values (
    p_customer_id,
    v_customer_name,
    p_amount,
    p_payment_method,
    nullif(trim(coalesce(p_reference_note, '')), ''),
    p_payment_date,
    coalesce(nullif(trim(p_recorded_by), ''), 'zack')
  )
  returning * into v_payment;

  v_remaining := p_amount;

  for v_order in
    select id, total_amount, amount_paid
    from public.orders
    where customer_id = p_customer_id
      and payment_status = 'fiado'
      and kitchen_status = 'entregado'
      and amount_paid < total_amount
    order by delivery_date asc, created_at asc, id asc
  loop
    exit when v_remaining <= 0;

    v_apply := least(v_remaining, v_order.total_amount - v_order.amount_paid);

    update public.orders
    set amount_paid = amount_paid + v_apply
    where id = v_order.id;

    v_remaining := v_remaining - v_apply;
  end loop;

  return to_jsonb(v_payment);
end;
$$;

-- 6. Grants & RLS Policies (Staff only via unforgeable app_metadata.app_role)
revoke all on public.menu_items, public.customers, public.orders, public.credit_payments, public.expenses from anon;
grant select, insert, update, delete on public.menu_items, public.customers, public.orders, public.credit_payments, public.expenses to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke execute on function public.record_credit_payment(bigint, numeric, text, date, text, text) from public, anon;
grant execute on function public.record_credit_payment(bigint, numeric, text, date, text, text) to authenticated;

alter table public.menu_items enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.credit_payments enable row level security;
alter table public.expenses enable row level security;

-- menu_items policies
create policy "staff_select_menu_items" on public.menu_items
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_insert_menu_items" on public.menu_items
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_update_menu_items" on public.menu_items
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_delete_menu_items" on public.menu_items
  for delete to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

-- customers policies
create policy "staff_select_customers" on public.customers
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_insert_customers" on public.customers
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_update_customers" on public.customers
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_delete_customers" on public.customers
  for delete to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

-- orders policies
create policy "staff_select_orders" on public.orders
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_insert_orders" on public.orders
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_update_orders" on public.orders
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_delete_orders" on public.orders
  for delete to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

-- credit_payments policies
create policy "staff_select_credit_payments" on public.credit_payments
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_insert_credit_payments" on public.credit_payments
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_update_credit_payments" on public.credit_payments
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_delete_credit_payments" on public.credit_payments
  for delete to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

-- expenses policies
create policy "staff_select_expenses" on public.expenses
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_insert_expenses" on public.expenses
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_update_expenses" on public.expenses
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

create policy "staff_delete_expenses" on public.expenses
  for delete to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'app_role') = 'staff'));

-- 7. Realtime Publication
alter publication supabase_realtime
  add table public.orders, public.menu_items, public.customers, public.credit_payments, public.expenses;
