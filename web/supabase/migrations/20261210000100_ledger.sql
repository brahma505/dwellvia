-- Ledger functions (ARCHITECTURE.md §2, §4; D6 SEC). The only code that writes ledger_entries and payments.
-- Schema `ledger` is exposed to the API, but only the server's service role may use it:
-- anon and authenticated have no USAGE on the schema and no EXECUTE on its functions.

create schema ledger;
revoke all on schema ledger from public, anon, authenticated;
grant usage on schema ledger to service_role;
alter default privileges in schema ledger revoke execute on functions from public;

-- A succeeded payment and a re-post after a won dispute are both 'payment' entries,
-- so double-posting is prevented by the forward-only state machine (row lock), not a unique index.

-- The acting user (passed from the server) must be the HOA's treasurer or an operator.
-- p_actor null means a system caller (Stripe webhook, cron job).
create function ledger.assert_actor(p_hoa uuid, p_actor uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_actor is null then return; end if;
  if exists (select 1 from public.operators where user_id = p_actor) then return; end if;
  if not exists (select 1 from public.memberships m where m.hoa_id = p_hoa and m.user_id = p_actor
                 and m.role = 'treasurer' and m.revoked_at is null) then
    raise exception 'not allowed: only the treasurer or an operator can change this HOA''s ledger' using errcode = '42501';
  end if;
end $$;

create function ledger.current_owner(p_unit uuid) returns uuid
language sql stable set search_path = '' as $$
  select owner_id from public.unit_ownerships where unit_id = p_unit and end_date is null
$$;

create function ledger.assert_unit(p_hoa uuid, p_unit uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.units where id = p_unit and hoa_id = p_hoa) then
    raise exception 'unit % is not in HOA %', p_unit, p_hoa using errcode = '22023';
  end if;
end $$;

-- Charges, late fees, credits and adjustments. Returns null when the (unit, kind, cycle) charge
-- already exists, so a rerun of the dues job is a no-op (D6 JOBS).
create function ledger.post_entry(p_hoa uuid, p_unit uuid, p_kind public.entry_kind, p_amount_cents integer,
  p_effective_date date, p_cycle_key text, p_memo text, p_actor uuid)
returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  perform ledger.assert_actor(p_hoa, p_actor);
  perform ledger.assert_unit(p_hoa, p_unit);
  if p_kind not in ('charge', 'late_fee', 'credit', 'adjustment') then
    raise exception 'payments are posted by record_payment_event or record_check' using errcode = '22023';
  end if;
  if p_kind in ('charge', 'late_fee') and (p_amount_cents <= 0 or p_cycle_key is null) then
    raise exception 'charges and late fees need a positive amount and a cycle' using errcode = '22023';
  end if;
  if p_kind = 'credit' and p_amount_cents >= 0 then
    raise exception 'a credit lowers what is owed, so its amount must be negative' using errcode = '22023';
  end if;
  insert into public.ledger_entries (hoa_id, unit_id, owner_id, kind, amount_cents, effective_date, cycle_key, memo, created_by)
  values (p_hoa, p_unit, ledger.current_owner(p_unit), p_kind, p_amount_cents, p_effective_date, p_cycle_key, coalesce(p_memo, ''), p_actor)
  on conflict (hoa_id, unit_id, kind, cycle_key) where kind in ('charge', 'late_fee') do nothing
  returning id into v_id;
  if v_id is not null and p_actor is not null then
    insert into public.audit_log (actor_user_id, hoa_id, action, entity, entity_id, details)
    values (p_actor, p_hoa, 'ledger.post_entry', 'ledger_entries', v_id::text,
            jsonb_build_object('kind', p_kind, 'amount_cents', p_amount_cents, 'unit_id', p_unit));
  end if;
  return v_id;
end $$;

-- Is moving a payment from p_from to p_to allowed? Forward only (ACH-1).
create function ledger.can_transition(p_from public.payment_status, p_to public.payment_status) returns boolean
language sql immutable as $$
  select case
    when p_from is null then p_to in ('processing', 'succeeded', 'failed')
    when p_from = 'processing' then p_to in ('succeeded', 'failed')
    when p_from = 'succeeded' then p_to in ('disputed', 'refunded', 'partially_refunded')
    when p_from = 'partially_refunded' then p_to in ('refunded', 'disputed')
    when p_from = 'disputed' then p_to = 'dispute_won'
    else false end
$$;

-- Apply one Stripe payment event. Returns the payment id and whether the event changed anything.
-- Out-of-order and duplicate events are no-ops (applied = false).
create function ledger.record_payment_event(p_hoa uuid, p_unit uuid, p_payment_intent_id text,
  p_method public.payment_method, p_amount_cents integer, p_status public.payment_status, p_failure_reason text)
returns table (payment_id uuid, applied boolean, previous_status public.payment_status)
language plpgsql set search_path = '' as $$
declare
  v_pay public.payments%rowtype;
  v_prev public.payment_status;
  v_entry uuid;
  v_refunded integer;
begin
  perform ledger.assert_unit(p_hoa, p_unit);
  select * into v_pay from public.payments where stripe_payment_intent_id = p_payment_intent_id for update;
  if found and v_pay.hoa_id <> p_hoa then
    raise exception 'payment belongs to another HOA' using errcode = '42501';
  end if;
  v_prev := case when found then v_pay.status else null end;

  if not ledger.can_transition(v_prev, p_status) then
    return query select v_pay.id, false, v_prev;
    return;
  end if;

  if v_prev is null then
    insert into public.payments (hoa_id, unit_id, owner_id, stripe_payment_intent_id, method, amount_cents, status,
                                 settled_at, failure_reason)
    values (p_hoa, p_unit, ledger.current_owner(p_unit), p_payment_intent_id, p_method, p_amount_cents, p_status,
            case when p_status = 'succeeded' then now() end, p_failure_reason)
    returning * into v_pay;
  else
    update public.payments set status = p_status,
      settled_at = case when p_status = 'succeeded' then now() else settled_at end,
      failure_reason = coalesce(p_failure_reason, failure_reason)
    where id = v_pay.id returning * into v_pay;
  end if;

  if p_status = 'succeeded' then
    insert into public.ledger_entries (hoa_id, unit_id, owner_id, kind, amount_cents, effective_date, payment_id, memo)
    values (p_hoa, v_pay.unit_id, v_pay.owner_id, 'payment', -v_pay.amount_cents, current_date, v_pay.id,
            case v_pay.method when 'ach' then 'Bank payment' else 'Card payment' end);
  elsif p_status = 'disputed' then
    -- Reverse only what hasn't already been refunded (D6 PAY).
    select coalesce(sum(amount_cents), 0) into v_refunded from public.refunds where payment_id = v_pay.id;
    select id into v_entry from public.ledger_entries where payment_id = v_pay.id and kind = 'payment' order by created_at limit 1;
    if v_pay.amount_cents - v_refunded > 0 then
      insert into public.ledger_entries (hoa_id, unit_id, owner_id, kind, amount_cents, effective_date, payment_id, reverses_entry_id, memo)
      values (p_hoa, v_pay.unit_id, v_pay.owner_id, 'payment_reversal', v_pay.amount_cents - v_refunded, current_date, v_pay.id,
              v_entry, 'Payment returned or disputed');
    end if;
  elsif p_status = 'dispute_won' then
    insert into public.ledger_entries (hoa_id, unit_id, owner_id, kind, amount_cents, effective_date, payment_id, memo)
    values (p_hoa, v_pay.unit_id, v_pay.owner_id, 'payment', -(v_pay.amount_cents - coalesce(
              (select sum(amount_cents) from public.refunds where payment_id = v_pay.id), 0)),
            current_date, v_pay.id, 'Dispute won: payment restored');
  end if;

  return query select v_pay.id, true, v_prev;
end $$;

-- A check the treasurer received. Posts at once; the bank deposit is confirmed separately.
create function ledger.record_check(p_hoa uuid, p_unit uuid, p_amount_cents integer, p_check_number text,
  p_received_on date, p_actor uuid)
returns uuid language plpgsql set search_path = '' as $$
declare v_pay uuid;
begin
  if p_actor is null then raise exception 'a check is recorded by a person' using errcode = '22023'; end if;
  perform ledger.assert_actor(p_hoa, p_actor);
  perform ledger.assert_unit(p_hoa, p_unit);
  if p_amount_cents <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;
  insert into public.payments (hoa_id, unit_id, owner_id, method, amount_cents, status, check_number, settled_at)
  values (p_hoa, p_unit, ledger.current_owner(p_unit), 'check', p_amount_cents, 'succeeded', nullif(p_check_number, ''),
          p_received_on::timestamptz)
  returning id into v_pay;
  insert into public.ledger_entries (hoa_id, unit_id, owner_id, kind, amount_cents, effective_date, payment_id, memo, created_by)
  values (p_hoa, p_unit, ledger.current_owner(p_unit), 'payment', -p_amount_cents, p_received_on, v_pay,
          'Check' || coalesce(' #' || nullif(p_check_number, ''), ''), p_actor);
  insert into public.audit_log (actor_user_id, hoa_id, action, entity, entity_id, details)
  values (p_actor, p_hoa, 'ledger.record_check', 'payments', v_pay::text, jsonb_build_object('amount_cents', p_amount_cents));
  return v_pay;
end $$;

create function ledger.confirm_check_deposits(p_hoa uuid, p_payment_ids uuid[], p_actor uuid)
returns integer language plpgsql set search_path = '' as $$
declare v_count integer;
begin
  if p_actor is null then raise exception 'a deposit is confirmed by a person' using errcode = '22023'; end if;
  perform ledger.assert_actor(p_hoa, p_actor);
  update public.payments set deposit_confirmed_at = now()
  where hoa_id = p_hoa and id = any (p_payment_ids) and method = 'check' and deposit_confirmed_at is null;
  get diagnostics v_count = row_count;
  insert into public.audit_log (actor_user_id, hoa_id, action, entity, details)
  values (p_actor, p_hoa, 'ledger.confirm_check_deposits', 'payments', jsonb_build_object('count', v_count));
  return v_count;
end $$;

-- The treasurer approves the opening balances from a committed roster import, once per HOA (D6 PAY).
-- p_balances: [{"unit_id": uuid, "cents": int}], cents > 0 owed, < 0 credit, 0 skipped.
create function ledger.approve_opening_balances(p_hoa uuid, p_import uuid, p_balances jsonb, p_as_of date, p_actor uuid)
returns integer language plpgsql set search_path = '' as $$
declare
  v_import public.roster_imports%rowtype;
  v_row jsonb;
  v_count integer := 0;
  v_cents integer;
begin
  if p_actor is null then raise exception 'opening balances are approved by a person' using errcode = '22023'; end if;
  if not exists (select 1 from public.memberships where hoa_id = p_hoa and user_id = p_actor and role = 'treasurer'
                 and revoked_at is null) then
    raise exception 'only the treasurer approves opening balances' using errcode = '42501';
  end if;
  select * into v_import from public.roster_imports where id = p_import and hoa_id = p_hoa and committed_at is not null;
  if not found then raise exception 'roster import not found or not committed' using errcode = '22023'; end if;

  insert into public.opening_balance_approvals (hoa_id, roster_import_id, approved_by_user_id, source_file_hash)
  values (p_hoa, p_import, p_actor, v_import.file_hash);   -- unique(hoa_id): a second approval fails

  for v_row in select * from jsonb_array_elements(p_balances) loop
    v_cents := (v_row ->> 'cents')::integer;
    continue when v_cents = 0;
    perform ledger.assert_unit(p_hoa, (v_row ->> 'unit_id')::uuid);
    insert into public.ledger_entries (hoa_id, unit_id, owner_id, kind, amount_cents, effective_date, cycle_key, memo, created_by)
    values (p_hoa, (v_row ->> 'unit_id')::uuid, ledger.current_owner((v_row ->> 'unit_id')::uuid), 'adjustment', v_cents,
            p_as_of, 'opening', 'Opening balance', p_actor);
    v_count := v_count + 1;
  end loop;

  insert into public.audit_log (actor_user_id, hoa_id, action, entity, entity_id, details)
  values (p_actor, p_hoa, 'ledger.approve_opening_balances', 'roster_imports', p_import::text,
          jsonb_build_object('entries', v_count, 'file_hash', v_import.file_hash));
  return v_count;
end $$;

revoke execute on all functions in schema ledger from public, anon, authenticated;
grant execute on all functions in schema ledger to service_role;
