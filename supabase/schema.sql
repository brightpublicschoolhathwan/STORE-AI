-- STORE AI backend starter
-- Run in Supabase SQL Editor. Review policies before production launch.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Player',
  role text not null default 'developer' check (role in ('developer','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  category text not null,
  version text not null default '1.0',
  description text not null default '' check (char_length(description) <= 3000),
  icon text not null default '🎮',
  package_name text,
  file_path text,
  external_download_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  rejection_reason text,
  downloads bigint not null default 0 check (downloads >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint games_download_source check (file_path is not null or external_download_url is not null)
);

create index if not exists games_status_created_idx on public.games(status, created_at desc);
create index if not exists games_owner_idx on public.games(owner_id);

-- New accounts always receive the developer role. Admin role must be assigned
-- manually by a trusted project owner in the Supabase SQL editor.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', 'Player'), 'developer');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_store_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.games enable row level security;

grant select on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update on public.games to authenticated;
grant select on public.games to anon;

drop policy if exists "Profiles visible to self and admins" on public.profiles;
create policy "Profiles visible to self and admins" on public.profiles
for select to authenticated using (id = (select auth.uid()) or public.is_store_admin());

drop policy if exists "Users update own display name" on public.profiles;
create policy "Users update own display name" on public.profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "Public can view approved games" on public.games;
create policy "Public can view approved games" on public.games
for select to anon, authenticated using (
  status = 'approved' or owner_id = (select auth.uid()) or public.is_store_admin()
);

drop policy if exists "Developers submit pending games" on public.games;
create policy "Developers submit pending games" on public.games
for insert to authenticated with check (
  owner_id = (select auth.uid()) and status = 'pending' and downloads = 0
);

drop policy if exists "Developers edit own pending games" on public.games;
create policy "Developers edit own pending games" on public.games
for update to authenticated using (
  owner_id = (select auth.uid()) and status = 'pending'
) with check (
  owner_id = (select auth.uid()) and status = 'pending'
);

drop policy if exists "Admins manage games" on public.games;
create policy "Admins manage games" on public.games
for all to authenticated using (public.is_store_admin())
with check (public.is_store_admin());

-- Private APK bucket. Do not make this bucket public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('game-builds', 'game-builds', false, 104857600, array['application/vnd.android.package-archive','application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = 104857600;

drop policy if exists "Developers upload to own folder" on storage.objects;
create policy "Developers upload to own folder" on storage.objects
for insert to authenticated with check (
  bucket_id = 'game-builds' and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Owners and admins read game builds" on storage.objects;
create policy "Owners and admins read game builds" on storage.objects
for select to authenticated using (
  bucket_id = 'game-builds' and (
    (storage.foldername(name))[1] = (select auth.uid())::text or public.is_store_admin()
  )
);

drop policy if exists "Owners delete own pending builds" on storage.objects;
create policy "Owners delete own pending builds" on storage.objects
for delete to authenticated using (
  bucket_id = 'game-builds' and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Admin setup: after creating your own account, run this once with its auth.users UUID:
-- update public.profiles set role = 'admin' where id = 'YOUR-USER-UUID';
-- Never expose a service_role key in the website or Android app.
