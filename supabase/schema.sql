-- AUREON account foundation
-- Run in the NEW AUREON Supabase project's SQL Editor.
-- Passwords are managed by Supabase Auth; never store password hashes here.

create table if not exists public.player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 3 and 24),
  country_code text not null default 'OTHER',
  wallet_preference text not null default 'later'
    check (wallet_preference in ('binance','okx','metamask','injected','later')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists player_profiles_username_lower_uidx
  on public.player_profiles (lower(username));

create table if not exists public.player_game_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;
alter table public.player_game_state enable row level security;

drop policy if exists "Players can read own profile" on public.player_profiles;
create policy "Players can read own profile"
  on public.player_profiles for select
  to authenticated using (auth.uid() = user_id);

drop policy if exists "Players can update own profile" on public.player_profiles;
create policy "Players can update own profile"
  on public.player_profiles for update
  to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Players can read own game state" on public.player_game_state;
create policy "Players can read own game state"
  on public.player_game_state for select
  to authenticated using (auth.uid() = user_id);

-- This demo stores non-redeemable virtual progress only. A player may save
-- their own demo state; never use this client-writable balance for real-money play.
drop policy if exists "Players can insert own demo state" on public.player_game_state;
create policy "Players can insert own demo state"
  on public.player_game_state for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "Players can update own demo state" on public.player_game_state;
create policy "Players can update own demo state"
  on public.player_game_state for update
  to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.handle_new_aureon_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
  requested_country text;
  requested_wallet text;
begin
  requested_username := coalesce(new.raw_user_meta_data ->> 'username', 'Explorer');
  requested_country := coalesce(new.raw_user_meta_data ->> 'country_code', 'OTHER');
  requested_wallet := coalesce(new.raw_user_meta_data ->> 'wallet_preference', 'later');

  insert into public.player_profiles (user_id, username, country_code, wallet_preference)
  values (
    new.id,
    left(requested_username, 24),
    requested_country,
    case when requested_wallet in ('binance','okx','metamask','injected','later')
      then requested_wallet else 'later' end
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_aureon_auth_user_created on auth.users;
create trigger on_aureon_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_aureon_user();

grant select, update on public.player_profiles to authenticated;
grant select on public.player_game_state to authenticated;
