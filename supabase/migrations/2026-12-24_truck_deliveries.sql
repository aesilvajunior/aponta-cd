-- Fase 3: Conferência de Entregas de Caminhão na Obra (Motorista + Responsável na Obra)
create table if not exists public.truck_deliveries (
  id uuid primary key default gen_random_uuid(),
  client_ref text unique,
  delivery_date date not null default current_date,
  order_number text not null,
  invoice_number text,
  vehicle_plate text,
  site_name text,
  driver_code text,
  driver_name text not null,
  receiver_name text not null,
  receiver_doc text,
  items jsonb not null default '[]'::jsonb,
  total_volumes integer not null default 0,
  checked_volumes integer not null default 0,
  divergence_count integer not null default 0,
  status text not null default 'concluido' check (status in ('concluido', 'divergencia')),
  notes text,
  driver_signature text,
  receiver_signature text,
  photo_data_url text,
  delivered_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_truck_deliveries_date on public.truck_deliveries (delivery_date desc, created_at desc);
create index if not exists idx_truck_deliveries_order on public.truck_deliveries (order_number);

alter table public.truck_deliveries enable row level security;

drop policy if exists "truck_deliveries_select_auth" on public.truck_deliveries;
create policy "truck_deliveries_select_auth" on public.truck_deliveries
  for select to authenticated using (true);

drop policy if exists "truck_deliveries_insert_auth" on public.truck_deliveries;
create policy "truck_deliveries_insert_auth" on public.truck_deliveries
  for insert to authenticated with check (true);

drop policy if exists "truck_deliveries_update_auth" on public.truck_deliveries;
create policy "truck_deliveries_update_auth" on public.truck_deliveries
  for update to authenticated using (true) with check (true);

drop policy if exists "truck_deliveries_delete_auth" on public.truck_deliveries;
create policy "truck_deliveries_delete_auth" on public.truck_deliveries
  for delete to authenticated using (true);

grant select, insert, update, delete on public.truck_deliveries to authenticated;
