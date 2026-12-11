-- Keep the profile bootstrap function callable by its auth.users trigger only.
-- It must not be exposed as an RPC to anon or authenticated clients.
revoke all on function public.handle_new_aureon_user()
  from public, anon, authenticated;
