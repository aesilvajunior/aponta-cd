-- ============================================================================
-- Aponta CD: Central de Expedição, Faturamento NF-e & Etiquetas Mercado Livre
-- Sem dependência de ERP externo.
-- Idempotente e em conformidade com Supabase Security Advisor (RLS + Secrets isolados).
-- ============================================================================

-- 1) Configurações públicas/operacionais (sem segredos sensíveis)
create table if not exists public.meli_settings (
  id integer primary key default 1 check (id = 1),
  connected boolean not null default false,
  seller_id text,
  seller_nickname text,
  client_id text,
  redirect_uri text,
  token_expires_at timestamptz,
  auto_invoice_enabled boolean not null default false,
  auto_print_enabled boolean not null default false,
  default_print_mode text not null default 'a4_1up',
  fiscal_provider text not null default 'focus_nfe',
  fiscal_environment text not null default 'homologacao',
  has_fiscal_token boolean not null default false,
  emitente_cnpj text,
  emitente_ie text,
  emitente_razao_social text,
  emitente_uf text not null default 'SP',
  emitente_crt text not null default '1',
  nfe_serie text not null default '2',
  default_ncm text not null default '69101000',
  default_cfop_intra text not null default '5102',
  default_cfop_inter text not null default '6108',
  default_csosn text not null default '102',
  default_origem text not null default '0',
  updated_at timestamptz not null default now()
);

insert into public.meli_settings (id)
values (1)
on conflict (id) do nothing;

-- 2) Cofre isolado de segredos (OAuth tokens + Client Secret + Token Fiscal)
-- NENHUM acesso para anon/authenticated via Data API; apenas service_role na Edge Function.
create table if not exists public.meli_secrets (
  id integer primary key default 1 check (id = 1),
  client_secret text,
  access_token text,
  refresh_token text,
  fiscal_api_token text,
  fiscal_api_base_url text,
  updated_at timestamptz not null default now()
);

insert into public.meli_secrets (id)
values (1)
on conflict (id) do nothing;

alter table public.meli_secrets enable row level security;
revoke all on table public.meli_secrets from public, anon, authenticated;

-- 3) Regras fiscais e endereço de picking por SKU
create table if not exists public.meli_sku_fiscal (
  sku text primary key,
  description text,
  ncm text not null default '69101000',
  cfop_intra text not null default '5102',
  cfop_inter text not null default '6108',
  csosn text not null default '102',
  origem text not null default '0',
  unit text not null default 'UN',
  cd_address text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_meli_sku_fiscal_addr on public.meli_sku_fiscal (cd_address);

-- 4) Fila de Pedidos, Faturamento NF-e e Etiquetas ZPL do Mercado Livre
create table if not exists public.meli_orders (
  order_id text primary key,
  shipment_id text,
  pack_id text,
  buyer_name text not null default '',
  buyer_nickname text,
  buyer_doc_type text,
  buyer_doc_number text,
  shipping_address jsonb not null default '{}'::jsonb,
  items jsonb not null default '[]'::jsonb,
  total_amount numeric(12,2) not null default 0,
  freight_amount numeric(12,2) not null default 0,
  meli_status text not null default 'paid',
  shipment_status text,
  shipment_substatus text,
  stage text not null default 'aguardando_faturamento',
  nfe_ref text,
  nfe_number text,
  nfe_serie text,
  nfe_key text,
  nfe_xml text,
  nfe_danfe_url text,
  nfe_status text,
  nfe_error text,
  label_zpl text,
  picking_printed_at timestamptz,
  label_printed_at timestamptz,
  invoiced_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meli_orders_stage on public.meli_orders (stage, created_at desc);
create index if not exists idx_meli_orders_shipment on public.meli_orders (shipment_id);

-- 5) RLS e Grants explícitos para meli_settings, meli_sku_fiscal e meli_orders
alter table public.meli_settings enable row level security;
alter table public.meli_sku_fiscal enable row level security;
alter table public.meli_orders enable row level security;

grant select, insert, update, delete on public.meli_settings to authenticated;
grant select, insert, update, delete on public.meli_sku_fiscal to authenticated;
grant select, insert, update, delete on public.meli_orders to authenticated;

drop policy if exists "auth_select_meli_settings" on public.meli_settings;
drop policy if exists "auth_insert_meli_settings" on public.meli_settings;
drop policy if exists "auth_update_meli_settings" on public.meli_settings;
create policy "auth_select_meli_settings" on public.meli_settings
  for select to authenticated using ((select auth.uid()) is not null);
create policy "auth_insert_meli_settings" on public.meli_settings
  for insert to authenticated with check ((select auth.uid()) is not null);
create policy "auth_update_meli_settings" on public.meli_settings
  for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "auth_select_meli_sku_fiscal" on public.meli_sku_fiscal;
drop policy if exists "auth_insert_meli_sku_fiscal" on public.meli_sku_fiscal;
drop policy if exists "auth_update_meli_sku_fiscal" on public.meli_sku_fiscal;
drop policy if exists "auth_delete_meli_sku_fiscal" on public.meli_sku_fiscal;
create policy "auth_select_meli_sku_fiscal" on public.meli_sku_fiscal
  for select to authenticated using ((select auth.uid()) is not null);
create policy "auth_insert_meli_sku_fiscal" on public.meli_sku_fiscal
  for insert to authenticated with check ((select auth.uid()) is not null);
create policy "auth_update_meli_sku_fiscal" on public.meli_sku_fiscal
  for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);
create policy "auth_delete_meli_sku_fiscal" on public.meli_sku_fiscal
  for delete to authenticated using ((select auth.uid()) is not null);

drop policy if exists "auth_select_meli_orders" on public.meli_orders;
drop policy if exists "auth_insert_meli_orders" on public.meli_orders;
drop policy if exists "auth_update_meli_orders" on public.meli_orders;
drop policy if exists "auth_delete_meli_orders" on public.meli_orders;
create policy "auth_select_meli_orders" on public.meli_orders
  for select to authenticated using ((select auth.uid()) is not null);
create policy "auth_insert_meli_orders" on public.meli_orders
  for insert to authenticated with check ((select auth.uid()) is not null);
create policy "auth_update_meli_orders" on public.meli_orders
  for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);
create policy "auth_delete_meli_orders" on public.meli_orders
  for delete to authenticated using ((select auth.uid()) is not null);
