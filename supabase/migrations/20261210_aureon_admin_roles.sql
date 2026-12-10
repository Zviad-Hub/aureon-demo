-- AUREON administrator role: server-only allowlist.
-- The named account must already exist in Supabase Auth before this migration is run.
create table if not exists public.aureon_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.aureon_admin_users enable row level security;
revoke all on table public.aureon_admin_users from anon, authenticated;
grant all on table public.aureon_admin_users to service_role;

do $$
declare
  target_user_id uuid;
begin
  select id into target_user_id
  from auth.users
  where lower(email) = lower('zvsajaia@protonmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'AUREON admin account zvsajaia@protonmail.com was not found in auth.users. Create/confirm the account, then rerun this migration.';
  end if;

  insert into public.aureon_admin_users (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;
end;
$$;
