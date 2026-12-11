-- AUREON per-player demo game accounting.
-- This is an internal DEMO_AUC ledger report, not cash revenue and not a
-- blockchain balance. Player balances are never reset when they leave the game.

create or replace view public.aureon_house_player_demo_summary as
select
  h.player_id,
  coalesce(sum(case when h.direction = 'IN' then h.amount else 0 end), 0)::bigint
    as total_demo_stakes_received,
  coalesce(sum(case when h.direction = 'OUT' then h.amount else 0 end), 0)::bigint
    as total_demo_winnings_paid,
  (
    coalesce(sum(case when h.direction = 'IN' then h.amount else 0 end), 0)
    - coalesce(sum(case when h.direction = 'OUT' then h.amount else 0 end), 0)
  )::bigint as net_demo_house_result,
  coalesce(a.balance, 0)::bigint as player_current_demo_balance,
  count(h.id)::bigint as recorded_game_movements
from public.aureon_house_ledger h
left join public.demo_credit_accounts a on a.user_id = h.player_id
group by h.player_id, a.balance;

revoke all on public.aureon_house_player_demo_summary from public, anon, authenticated;
grant select on public.aureon_house_player_demo_summary to service_role;

comment on view public.aureon_house_player_demo_summary is
  'Per-player DEMO_AUC stakes, winnings, net house result and current player balance. Internal demo accounting only; not cash or on-chain funds.';
