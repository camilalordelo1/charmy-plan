create extension if not exists pgcrypto with schema extensions;

create table public.charmy_calendar (
  id integer primary key check (id = 1),
  posts jsonb check (jsonb_typeof(posts) = 'array'),
  revision integer not null default 0
);
insert into public.charmy_calendar (id) values (1);
alter table public.charmy_calendar enable row level security;
revoke all on public.charmy_calendar from public, anon, authenticated;
grant select, update on public.charmy_calendar to service_role;

create table public.charmy_access (
  id integer primary key check (id = 1),
  password_hash text not null
);
alter table public.charmy_access enable row level security;
revoke all on public.charmy_access from public, anon, authenticated;
grant select on public.charmy_access to service_role;

create function public.charmy_check_password(candidate text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.charmy_access
    where id = 1 and password_hash = extensions.crypt(candidate, password_hash)
  );
$$;
revoke all on function public.charmy_check_password(text) from public, anon, authenticated;
grant execute on function public.charmy_check_password(text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('charmy-media', 'charmy-media', false, 52428800,
        array['image/avif', 'image/gif', 'image/jpeg', 'image/png', 'image/webp',
              'video/mp4', 'video/quicktime', 'video/webm', 'video/ogg']);
