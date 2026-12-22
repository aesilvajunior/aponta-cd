-- ============================================================================
-- Aponta CD: Controle de Intervalo / Almoço (1h16 = 76 minutos, sem tolerância)
-- Acesso operacional exclusivo para Líder / Gestor / Admin.
-- ============================================================================

create table if not exists public.lunch_breaks (
  id uuid primary key default gen_random_uuid(),
  operator_code text not null,
  operator_name text not null,
  shift text,
  work_date date not null default current_date,
  start_time timestamptz not null default now(),
  expected_end_time timestamptz not null,
  end_time timestamptz,
  allowed_minutes integer not null default 76,
  duration_seconds integer,
  exceeded_seconds integer not null default 0,
  status text not null default 'in_progress', -- 'in_progress' | 'on_time' | 'exceeded' | 'early'
  notes text,
  started_by text,
  ended_by text,
  adjusted_manually boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lunch_breaks_date on public.lunch_breaks (work_date desc, start_time desc);
create index if not exists idx_lunch_breaks_active on public.lunch_breaks (status) where status = 'in_progress';
create index if not exists idx_lunch_breaks_operator on public.lunch_breaks (operator_code, work_date desc);

alter table public.lunch_breaks enable row level security;
grant select, insert, update, delete on public.lunch_breaks to authenticated;

drop policy if exists "auth_select_lunch_breaks" on public.lunch_breaks;
drop policy if exists "auth_insert_lunch_breaks" on public.lunch_breaks;
drop policy if exists "auth_update_lunch_breaks" on public.lunch_breaks;
drop policy if exists "auth_delete_lunch_breaks" on public.lunch_breaks;

create policy "auth_select_lunch_breaks" on public.lunch_breaks
  for select to authenticated using ((select auth.uid()) is not null);
create policy "auth_insert_lunch_breaks" on public.lunch_breaks
  for insert to authenticated with check ((select auth.uid()) is not null);
create policy "auth_update_lunch_breaks" on public.lunch_breaks
  for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);
create policy "auth_delete_lunch_breaks" on public.lunch_breaks
  for delete to authenticated using ((select auth.uid()) is not null);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lunch_breaks'
  ) then
    alter publication supabase_realtime add table public.lunch_breaks;
  end if;
end $$;
