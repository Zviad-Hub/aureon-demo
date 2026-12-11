-- Backfill existing withdrawal requests into the durable payout queue.
-- Historical DEMO_AUC requests are explicitly blocked; no transfer is attempted.

insert into public.aureon_payout_jobs (
  withdrawal_request_id, user_id, wallet_address, request_type,
  credits_requested, credits_net, asset_code, status, idempotency_key,
  failure_code, failure_message
)
select
  w.id, w.user_id, w.wallet_address, w.request_type,
  w.credits_requested, w.credits_net, 'DEMO_AUC', 'blocked',
  'aureon-withdrawal:' || w.id::text,
  'DEMO_ASSET_NOT_REDEEMABLE',
  'Historical demo-credit request. No on-chain payout is permitted.'
from public.aureon_withdrawal_requests w
on conflict (withdrawal_request_id) do nothing;
