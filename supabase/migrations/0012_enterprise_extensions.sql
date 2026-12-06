-- 0012_enterprise_extensions.sql
-- Additive non-destructive enterprise extensions for Retail ERP SaaS.
-- Review carefully before running `npx supabase db push` against production.

begin;

-- 1. Tenant & Organization Enhancements
alter table public.tenants
  add column if not exists status text not null default 'active' check (status in ('active', 'trial', 'suspended', 'cancelled')),
  add column if not exists slug text,
  add column if not exists plan_code text not null default 'starter';

alter table public.companies
  add column if not exists pan text,
  add column if not exists logo_url text,
  add column if not exists address text,
  add column if not exists state_code text default '27',
  add column if not exists business_vertical text not null default 'general_retail',
  add column if not exists invoice_prefix text not null default 'INV',
  add column if not exists branding jsonb not null default '{}',
  add column if not exists active boolean not null default true;

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  company_id uuid not null,
  name text not null,
  code text not null,
  address text,
  state_code text default '27',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(tenant_id, id),
  unique(tenant_id, code),
  foreign key(tenant_id, company_id) references public.companies(tenant_id, id)
);

alter table public.locations
  add column if not exists company_id uuid,
  add column if not exists branch_id uuid,
  add column if not exists state_code text default '27',
  add column if not exists address text;

-- 2. SaaS Super Admin Governance Tables
create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  monthly_price_minor bigint not null default 0 check (monthly_price_minor >= 0),
  annual_price_minor bigint not null default 0 check (annual_price_minor >= 0),
  max_stores integer not null default 1 check (max_stores > 0),
  max_employees integer not null default 5 check (max_employees > 0),
  max_devices integer not null default 2 check (max_devices > 0),
  allowed_apps jsonb not null default '["retail-pos","back-office","stock-audit","company-admin"]',
  features jsonb not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  subscription_id uuid not null,
  invoice_no text not null,
  amount_minor bigint not null check (amount_minor >= 0),
  billing_cycle text not null check (billing_cycle in ('monthly', 'annual')),
  status text not null default 'issued' check (status in ('draft', 'issued', 'paid', 'void')),
  due_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique(tenant_id, invoice_no),
  foreign key(tenant_id, subscription_id) references public.subscriptions(tenant_id, id)
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  subject text not null,
  description text not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  created_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'maintenance')),
  active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. RBAC Invitations & Session Tracking
create table if not exists public.employee_invitations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  email text not null,
  name text not null,
  employee_code text not null,
  role_ids jsonb not null default '[]',
  location_ids jsonb not null default '[]',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique(tenant_id, email)
);

create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id),
  user_id uuid not null,
  employee_id uuid,
  device_label text,
  ip_address text,
  revoked boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 4. Catalog, GST & Procurement Extensions
alter table public.product_variants
  add column if not exists mrp_minor bigint not null default 0 check (mrp_minor >= 0),
  add column if not exists purchase_price_minor bigint not null default 0 check (purchase_price_minor >= 0),
  add column if not exists wholesale_price_minor bigint not null default 0 check (wholesale_price_minor >= 0),
  add column if not exists min_stock numeric(18,3) not null default 0,
  add column if not exists reorder_level numeric(18,3) not null default 0,
  add column if not exists image_url text,
  add column if not exists tax_inclusive boolean not null default true,
  add column if not exists track_batches boolean not null default false,
  add column if not exists track_serials boolean not null default false;

create table if not exists public.customer_groups (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  name text not null,
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  price_list_id uuid,
  created_at timestamptz not null default now(),
  unique(tenant_id, id),
  unique(tenant_id, name)
);

alter table public.customers
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists gstin text,
  add column if not exists customer_group_id uuid;

create table if not exists public.purchase_invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  document_no text not null,
  supplier_id uuid not null,
  location_id uuid not null,
  goods_receipt_id uuid,
  total_minor bigint not null default 0 check (total_minor >= 0),
  paid_minor bigint not null default 0 check (paid_minor >= 0),
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  unique(tenant_id, id),
  unique(tenant_id, document_no),
  foreign key(tenant_id, supplier_id) references public.suppliers(tenant_id, id),
  foreign key(tenant_id, location_id) references public.locations(tenant_id, id)
);

create table if not exists public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  supplier_id uuid not null,
  purchase_invoice_id uuid,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null,
  reference text,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key(tenant_id, supplier_id) references public.suppliers(tenant_id, id)
);

-- 5. Sales GST & Idempotency Extensions
alter table public.sales_invoices
  add column if not exists company_id uuid,
  add column if not exists register_id uuid,
  add column if not exists cashier_employee_id uuid,
  add column if not exists salesperson_employee_id uuid,
  add column if not exists invoice_type text not null default 'B2C' check (invoice_type in ('B2B', 'B2C')),
  add column if not exists place_of_supply text default '27',
  add column if not exists subtotal_minor bigint not null default 0,
  add column if not exists discount_minor bigint not null default 0,
  add column if not exists cgst_minor bigint not null default 0,
  add column if not exists sgst_minor bigint not null default 0,
  add column if not exists igst_minor bigint not null default 0,
  add column if not exists round_off_minor bigint not null default 0,
  add column if not exists paid_minor bigint not null default 0,
  add column if not exists idempotency_key text,
  add column if not exists offline_local_id text;

create unique index if not exists sales_invoices_tenant_idem_idx
  on public.sales_invoices(tenant_id, idempotency_key)
  where idempotency_key is not null;

alter table public.sales_invoice_items
  add column if not exists hsn text,
  add column if not exists cgst_minor bigint not null default 0,
  add column if not exists sgst_minor bigint not null default 0,
  add column if not exists igst_minor bigint not null default 0,
  add column if not exists batch_id uuid,
  add column if not exists serial_number_id uuid;

-- 6. RLS Lockdown on All New Tables
do $$
declare t text;
begin
  foreach t in array array[
    'branches',
    'subscription_plans',
    'subscription_invoices',
    'support_tickets',
    'announcements',
    'employee_invitations',
    'user_sessions',
    'customer_groups',
    'purchase_invoices',
    'supplier_payments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 7. Atomic Stock Movement RPC (Row-Locked)
create or replace function public.apply_stock_movement_atomic(
  p_tenant_id uuid,
  p_location_id uuid,
  p_variant_id uuid,
  p_quantity_delta numeric,
  p_event_key text,
  p_reason text,
  p_allow_negative boolean default false
) returns table (applied boolean, duplicate boolean, new_quantity numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing numeric;
  v_next numeric;
begin
  if p_quantity_delta = 0 then
    raise exception 'quantity_delta cannot be zero';
  end if;

  if exists(select 1 from public.stock_movements where tenant_id = p_tenant_id and event_key = p_event_key) then
    select coalesce(quantity, 0) into v_existing
      from public.stock_balances
      where tenant_id = p_tenant_id and location_id = p_location_id and variant_id = p_variant_id;
    return query select false, true, coalesce(v_existing, 0);
    return;
  end if;

  insert into public.stock_balances(tenant_id, location_id, variant_id, quantity)
  values (p_tenant_id, p_location_id, p_variant_id, 0)
  on conflict (tenant_id, location_id, variant_id) do nothing;

  select quantity into v_existing
  from public.stock_balances
  where tenant_id = p_tenant_id and location_id = p_location_id and variant_id = p_variant_id
  for update;

  v_next := coalesce(v_existing, 0) + p_quantity_delta;
  if not p_allow_negative and v_next < 0 then
    raise exception 'Insufficient stock for variant % (available %, delta %)', p_variant_id, v_existing, p_quantity_delta;
  end if;

  update public.stock_balances
  set quantity = v_next
  where tenant_id = p_tenant_id and location_id = p_location_id and variant_id = p_variant_id;

  insert into public.stock_movements(tenant_id, location_id, variant_id, quantity_delta, event_key, reason)
  values (p_tenant_id, p_location_id, p_variant_id, p_quantity_delta, p_event_key, p_reason);

  return query select true, false, v_next;
end;
$$;

revoke all on function public.apply_stock_movement_atomic(uuid, uuid, uuid, numeric, text, text, boolean) from public, anon, authenticated;

commit;
