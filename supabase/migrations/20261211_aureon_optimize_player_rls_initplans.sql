-- Optimize existing player-owned RLS policies without changing their access rules.
-- auth.uid() is evaluated once per statement instead of once per candidate row.

drop policy if exists "Players can read own game rounds" on public.aureon_game_rounds;
create policy "Players can read own game rounds"
on public.aureon_game_rounds for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players can read own treasure claims" on public.aureon_treasure_claims;
create policy "Players can read own treasure claims"
on public.aureon_treasure_claims for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players can read own withdrawal requests" on public.aureon_withdrawal_requests;
create policy "Players can read own withdrawal requests"
on public.aureon_withdrawal_requests for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players can read own demo credit account" on public.demo_credit_accounts;
create policy "Players can read own demo credit account"
on public.demo_credit_accounts for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players can read own demo credit ledger" on public.demo_credit_ledger;
create policy "Players can read own demo credit ledger"
on public.demo_credit_ledger for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players can read own game state" on public.player_game_state;
create policy "Players can read own game state"
on public.player_game_state for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players can read own profile" on public.player_profiles;
create policy "Players can read own profile"
on public.player_profiles for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players can update own profile" on public.player_profiles;
create policy "Players can update own profile"
on public.player_profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own wallet link" on public.user_wallet_links;
create policy "Users can read their own wallet link"
on public.user_wallet_links for select to authenticated
using ((select auth.uid()) = user_id);
