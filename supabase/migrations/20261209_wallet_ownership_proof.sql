-- AUREON wallet ownership proof (Sepolia demo only).
-- Challenges are short-lived and writable only by the trusted Edge Function.
create table if not exists public.wallet_link_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wallet_address text not null,
  message text not null,
  nonce text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists wallet_link_challenges_user_created_idx
  on public.wallet_link_challenges(user_id, created_at desc);

create table if not exists public.user_wallet_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wallet_address text not null,
  verified_at timestamptz not null default now()
);

create unique index if not exists user_wallet_links_wallet_address_lower_uidx
  on public.user_wallet_links(lower(wallet_address));

alter table public.wallet_link_challenges enable row level security;
alter table public.user_wallet_links enable row level security;

drop policy if exists "Users can read their own wallet link" on public.user_wallet_links;
create policy "Users can read their own wallet link"
  on public.user_wallet_links for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.wallet_link_challenges from anon, authenticated;
revoke all on public.user_wallet_links from anon, authenticated;
grant select on public.user_wallet_links to authenticated;
grant all on public.wallet_link_challenges to service_role;
grant all on public.user_wallet_links to service_role;
