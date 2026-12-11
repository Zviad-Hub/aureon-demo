-- Unified player balance withdrawals use request_type='balance'.
-- Keep legacy request types accepted for historical records.
alter table public.aureon_payout_jobs
  drop constraint if exists aureon_payout_jobs_request_type_check;
alter table public.aureon_payout_jobs
  add constraint aureon_payout_jobs_request_type_check
  check (request_type = any (array['deposit_refund','game_winnings','balance']));
