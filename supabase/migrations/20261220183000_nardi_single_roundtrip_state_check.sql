create or replace function public.aureon_nardi_commit_session_checked(
  p_session_id uuid,
  p_user_id uuid,
  p_expected_version integer,
  p_expected_state jsonb,
  p_state jsonb,
  p_status text,
  p_stake_delta bigint default 0
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_row public.aureon_nardi_sessions%rowtype;
  v_free bigint; v_own bigint; v_free_stake bigint:=0; v_own_stake bigint:=0;
  v_reserved numeric:=0; v_total_stake bigint; v_payout bigint:=0; v_balance bigint;
begin
  if p_session_id is null or p_user_id is null or p_expected_version is null
     or p_expected_state is null or jsonb_typeof(p_expected_state)<>'object'
     or p_state is null or p_status not in ('active','won','lost')
     or p_stake_delta is null or p_stake_delta<0 or p_stake_delta>100 then
    raise exception 'Invalid Nardi commit';
  end if;

  select * into v_row
    from public.aureon_nardi_sessions
   where session_id=p_session_id and user_id=p_user_id
   for update;

  if not found or v_row.status<>'active'
     or v_row.version<>p_expected_version
     or v_row.state is distinct from p_expected_state then
    raise exception 'Nardi session conflict';
  end if;

  v_total_stake:=v_row.stake+p_stake_delta;

  if p_stake_delta>0 then
    select free_spin_balance,withdrawable_balance into v_free,v_own
      from public.demo_credit_accounts where user_id=p_user_id for update;
    if not found then raise exception 'AUREON account is missing'; end if;

    select coalesce(sum(credits_requested),0) into v_reserved
      from public.aureon_withdrawal_requests
     where user_id=p_user_id and status in ('pending','approved','paid');

    if v_free+greatest(v_own-v_reserved,0)<p_stake_delta then
      raise exception 'Insufficient available AUC for double';
    end if;

    v_free_stake:=least(v_free,p_stake_delta);
    v_own_stake:=p_stake_delta-v_free_stake;
    if v_own_stake>greatest(v_own-v_reserved,0) then
      raise exception 'Insufficient available withdrawable AUC for double';
    end if;

    update public.demo_credit_accounts
       set free_spin_balance=free_spin_balance-v_free_stake,
           withdrawable_balance=withdrawable_balance-v_own_stake,
           balance=balance-p_stake_delta,updated_at=pg_catalog.now()
     where user_id=p_user_id returning balance into v_balance;

    insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
    values(p_user_id,'game_debit',-p_stake_delta,'NARDI double/redouble stake debit');
  end if;

  if p_status='won' then
    v_payout:=v_total_stake+floor(v_total_stake::numeric*0.90+0.5)::bigint;
    update public.demo_credit_accounts
       set withdrawable_balance=withdrawable_balance+v_payout,
           balance=balance+v_payout,updated_at=pg_catalog.now()
     where user_id=p_user_id returning balance into v_balance;

    insert into public.demo_credit_ledger(user_id,entry_type,amount,description)
    values(p_user_id,'game_win',v_payout,'NARDI win payout: stake returned plus rounded 90% winnings');
  elsif p_stake_delta=0 then
    select balance into v_balance
      from public.demo_credit_accounts where user_id=p_user_id;
  end if;

  update public.aureon_nardi_sessions
     set state=p_state,stake=v_total_stake,payout=v_payout,status=p_status,
         version=version+1,updated_at=pg_catalog.now()
   where session_id=p_session_id and user_id=p_user_id
   returning * into v_row;

  update public.player_game_state
     set state=pg_catalog.jsonb_set(coalesce(state,'{}'::jsonb),'{balance}',pg_catalog.to_jsonb(v_balance),true),
         updated_at=pg_catalog.now()
   where user_id=p_user_id;

  return pg_catalog.jsonb_build_object(
    'sessionId',v_row.session_id,'version',v_row.version,'state',v_row.state,
    'stake',v_row.stake,'payout',v_row.payout,'status',v_row.status,'balance',v_balance
  );
end;
$function$;

revoke all on function public.aureon_nardi_commit_session_checked(uuid,uuid,integer,jsonb,jsonb,text,bigint) from public, anon, authenticated;
grant execute on function public.aureon_nardi_commit_session_checked(uuid,uuid,integer,jsonb,jsonb,text,bigint) to service_role;
