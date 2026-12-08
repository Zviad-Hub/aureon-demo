-- AUREON: server-authoritative, non-redeemable demo credit ledger.
-- This migration does NOT enable real-money deposits, withdrawals, or cash-out.
-- Only a trusted server/Edge Function may call the credit RPC after independently
-- verifying a successful Sepolia transaction. Never call it from browser code.

create table if not exists public.demo_credit_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.demo_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_type text not null
    check (entry_type in ('testnet_credit','game_debit','game_win','admin_adjustment')),
  amount bigint not null check (amount <> 0),
  network text,
  reference_hash text,
  block_number bigint,
  description text,
  created_at timestamptz not null default now(),
  constraint demo_credit_ledger_hash_format
    check (reference_hash is null or reference_hash ~ '^0x[a-fA-F0-9]{64}$')
);

-- A blockchain transaction can fund at most one AUREON demo-credit entry.
create unique index if not exists demo_credit_ledger_unique_reference_hash
  on public.demo_credit_ledger (lower(reference_hash))
  where reference_hash is not null;

create index if not exists demo_credit_ledger_user_created_idx
  on public.demo_credit_ledger (user_id, created_at desc);

alter table public.demo_credit_accounts enable row level security;
alter table public.demo_credit_ledger enable row level security;

drop policy if exists "Players can read own demo credit account" on public.demo_credit_accounts;
create policy "Players can read own demo credit account"
  on public.demo_credit_accounts for select
  to authenticated using (auth.uid() = user_id);

drop policy if exists "Players can read own demo credit ledger" on public.demo_credit_ledger;
create policy "Players can read own demo credit ledger"
  on public.demo_credit_ledger for select
  to authenticated using (auth.uid() = user_id);

-- Intentionally no INSERT/UPDATE/DELETE policies for authenticated users.
-- The service role bypasses RLS and is used only by trusted server-side code.
grant select on public.demo_credit_accounts to authenticated;
grant select on public.demo_credit_ledger to authenticated;
revoke insert, update, delete on public.demo_credit_accounts from anon, authenticated;
revoke insert, update, delete on public.demo_credit_ledger from anon, authenticated;

-- Atomic + idempotency-protected crediting entry point for a trusted verifier.
-- The caller must already have verified the transaction on Sepolia and computed
-- the demo-credit amount. The service_role key must never be exposed in the browser.
create or replace function public.credit_verified_sepolia_demo(
  p_user_id uuid,
  p_tx_hash text,
  p_credit_amount bigint,
  p_block_number bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_balance bigint;
begin
  if p_user_id is null then
    raise exception 'user_id is required';
  end if;
  if p_tx_hash is null or p_tx_hash !~ '^0x[a-fA-F0-9]{64}$' then
    raise exception 'invalid transaction hash';
  end if;
  if p_credit_amount is null or p_credit_amount <= 0 then
    raise exception 'credit amount must be positive';
  end if;
  if p_block_number is null or p_block_number <= 0 then
    raise exception 'invalid block number';
  end if;

  insert into public.demo_credit_accounts (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  -- The unique transaction-hash index prevents replay/double-crediting.
  insert into public.demo_credit_ledger
    (user_id, entry_type, amount, network, reference_hash, block_number, description)
  values
    (p_user_id, 'testnet_credit', p_credit_amount, 'sepolia',
     lower(p_tx_hash), p_block_number, 'Verified Sepolia testnet transfer');

  update public.demo_credit_accounts
     set balance = balance + p_credit_amount,
         updated_at = now()
   where user_id = p_user_id
   returning balance into new_balance;

  return new_balance;
end;
$$;

revoke all on function public.credit_verified_sepolia_demo(uuid, text, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.credit_verified_sepolia_demo(uuid, text, bigint, bigint)
  to service_role;
