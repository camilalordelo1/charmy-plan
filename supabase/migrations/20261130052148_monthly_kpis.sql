create table public.charmy_kpis (
  month date primary key check (extract(day from month) = 1),
  measurements jsonb not null check (jsonb_typeof(measurements) = 'object'),
  revision integer not null default 1 check (revision > 0)
);
alter table public.charmy_kpis enable row level security;
revoke all on public.charmy_kpis from public, anon, authenticated;
grant select, insert, update on public.charmy_kpis to service_role;
