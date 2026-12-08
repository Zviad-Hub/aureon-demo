-- Apply once in Supabase SQL Editor for AUREON demo cloud saves.
-- These permissions are only for non-redeemable virtual demo progress.
drop policy if exists "Players can insert own demo state" on public.player_game_state;
create policy "Players can insert own demo state"
  on public.player_game_state for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "Players can update own demo state" on public.player_game_state;
create policy "Players can update own demo state"
  on public.player_game_state for update
  to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.player_game_state to authenticated;
