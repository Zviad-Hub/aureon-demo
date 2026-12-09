-- AUREON: make player_game_state client read-only.
-- The browser may read its own progress, but cannot overwrite balance or settlement state.
-- Trusted SECURITY DEFINER settlement functions continue to update the row server-side.

drop policy if exists "Players can insert own demo state" on public.player_game_state;
drop policy if exists "Players can update own demo state" on public.player_game_state;

revoke insert, update, delete on public.player_game_state from anon, authenticated;
grant select on public.player_game_state to authenticated;
