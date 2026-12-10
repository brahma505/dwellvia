-- Dwellvia core schema (ARCHITECTURE.md §3–5).
-- Money is integer cents. ledger_entries is append-only. Browser roles (anon, authenticated)
-- may only SELECT, and only rows of HOAs they belong to; every write goes through server code.

create extension if not exists pgcrypto with schema extensions;

-- ---------- Enums (defined once here; TS types are generated from them) ----------
create type public.member_role as enum ('treasurer', 'board_viewer');
create type public.dues_frequency as enum ('monthly', 'quarterly', 'annual');
create type public.fee_type as enum ('flat', 'percent');
create type public.payment_method as enum ('card', 'ach', 'check');
create type public.payment_status as enum ('processing', 'succeeded', 'failed', 'disputed', 'dispute_won', 'refunded', 'partially_refunded');
create type public.match_status as enum ('matched', 'unmatched');
create type public.entry_kind as enum ('charge', 'late_fee', 'payment', 'payment_reversal', 'credit', 'adjustment');
create type public.notice_kind as enum ('dues', 'reminder', 'late_fee', 'payment_failed', 'receipt', 'balance_link');
create type public.notice_status as enum ('queued', 'sent', 'bounced', 'failed');
create type public.exception_kind as enum ('unmatched_payment', 'bounce', 'payment_failed', 'dispute', 'balance_mismatch', 'unconfirmed_check');
create type public.exception_status as enum ('open', 'resolved');
create type public.after_handover as enum ('stay_board_viewer', 'leave');

-- ---------- Tenancy and access ----------
create table public.hoas (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  state char(2) not null,
  timezone text not null default 'America/New_York',
  stripe_account_id text unique,
  charges_enabled boolean not null default false,
  sends_paused boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.operators (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  user_id uuid not null references auth.users (id),
  role public.member_role not null,
  invited_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index memberships_one_active on public.memberships (hoa_id, user_id) where revoked_at is null;
create unique index memberships_one_treasurer on public.memberships (hoa_id) where revoked_at is null and role = 'treasurer';

-- Invitations, including treasurer handovers (J6): nothing changes until the invitee accepts.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  email text not null,
  user_id uuid not null references auth.users (id),
  role public.member_role not null,
  invited_by uuid not null references auth.users (id),
  handover_from_membership_id uuid references public.memberships (id),
  outgoing_after public.after_handover,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  cancelled_at timestamptz,
  check ((handover_from_membership_id is null) = (outgoing_after is null))
);
create unique index invitations_one_open on public.invitations (hoa_id, user_id) where accepted_at is null and cancelled_at is null;

-- ---------- Homes and owners ----------
create table public.units (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  label text not null,
  address text not null default '',
  unique (hoa_id, label)
);

create table public.owners (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);

create table public.unit_ownerships (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  unit_id uuid not null references public.units (id),
  owner_id uuid not null references public.owners (id),
  start_date date not null default current_date,
  end_date date
);
create unique index unit_ownerships_one_current on public.unit_ownerships (unit_id) where end_date is null;

-- ---------- Settings ----------
create table public.dues_schedules (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  amount_cents integer not null check (amount_cents > 0),
  frequency public.dues_frequency not null,
  first_due_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index dues_schedules_one_active on public.dues_schedules (hoa_id) where active;

create table public.late_fee_policies (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  source_document_name text not null,
  adopted_on date not null,
  grace_days integer not null check (grace_days >= 0),
  fee_type public.fee_type not null,
  fee_cents integer check (fee_cents > 0),
  fee_bps integer check (fee_bps > 0 and fee_bps <= 10000),
  max_fee_cents integer check (max_fee_cents > 0),
  only_after_notice_delivered boolean not null default true,
  notice_wording text not null,
  approved_by_user_id uuid not null references auth.users (id),
  approved_at timestamptz not null default now(),
  effective_from date not null default current_date,
  superseded_at timestamptz,
  check ((fee_type = 'flat' and fee_cents is not null and fee_bps is null)
      or (fee_type = 'percent' and fee_bps is not null and fee_cents is null))
);
-- LATE-1: at most one active policy per HOA; none means no late fees, ever.
create unique index late_fee_policies_one_active on public.late_fee_policies (hoa_id) where superseded_at is null;

-- Roster imports: the uploaded rows are read and written whole, so JSON is fine.
create table public.roster_imports (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  uploaded_by uuid not null references auth.users (id),
  file_name text not null,
  file_hash text not null,
  rows jsonb not null,
  committed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.opening_balance_approvals (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null unique references public.hoas (id),
  roster_import_id uuid not null references public.roster_imports (id),
  approved_by_user_id uuid not null references auth.users (id),
  approved_at timestamptz not null default now(),
  source_file_hash text not null
);

-- ---------- Money (written only by the ledger schema's functions) ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  unit_id uuid references public.units (id),
  owner_id uuid references public.owners (id),
  stripe_payment_intent_id text unique,
  method public.payment_method not null,
  amount_cents integer not null check (amount_cents > 0),
  status public.payment_status not null,
  match_status public.match_status not null default 'matched',
  check_number text,
  deposit_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  failure_reason text
);
create index payments_hoa_unit on public.payments (hoa_id, unit_id);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  payment_id uuid not null references public.payments (id),
  stripe_refund_id text unique,
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  unit_id uuid not null references public.units (id),
  owner_id uuid references public.owners (id),
  kind public.entry_kind not null,
  amount_cents integer not null check (amount_cents <> 0), -- + increases what is owed, − decreases it
  effective_date date not null,
  cycle_key text,
  payment_id uuid references public.payments (id),
  reverses_entry_id uuid unique references public.ledger_entries (id),
  refund_id uuid references public.refunds (id),
  memo text not null default '',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
-- D6 JOBS: one charge and one late fee per unit per cycle, however often a job reruns.
create unique index ledger_one_charge_per_cycle on public.ledger_entries (hoa_id, unit_id, kind, cycle_key)
  where kind in ('charge', 'late_fee');
create index ledger_hoa_unit_date on public.ledger_entries (hoa_id, unit_id, effective_date);

create or replace function public.reject_ledger_mutation() returns trigger language plpgsql as $$
begin
  raise exception 'ledger_entries is append-only; post a reversing entry instead' using errcode = 'P0001';
end $$;
create trigger ledger_entries_append_only before update or delete on public.ledger_entries
  for each row execute function public.reject_ledger_mutation();

-- ---------- Integrations, notices, owner links ----------
create table public.stripe_events (
  id text primary key,
  account_id text,
  type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  owner_id uuid references public.owners (id),
  unit_id uuid not null references public.units (id),
  kind public.notice_kind not null,
  cycle_key text not null,
  step integer not null default 0,
  to_email text not null,
  subject text not null,
  provider_message_id text,
  status public.notice_status not null default 'queued',
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (hoa_id, unit_id, kind, cycle_key, step)
);

create table public.balance_link_tokens (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  unit_id uuid not null references public.units (id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.exceptions (
  id uuid primary key default gen_random_uuid(),
  hoa_id uuid not null references public.hoas (id),
  kind public.exception_kind not null,
  ref_id text not null,
  summary text not null,
  status public.exception_status not null default 'open',
  opened_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id)
);
create unique index exceptions_one_open on public.exceptions (hoa_id, kind, ref_id) where status = 'open';

create table public.time_logs (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references auth.users (id),
  hoa_id uuid not null references public.hoas (id),
  minutes integer not null check (minutes > 0),
  activity text not null,
  logged_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  hoa_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}',
  at timestamptz not null default now()
);

-- ---------- Derived balances (never stored by hand) ----------
create view public.unit_balances with (security_invoker = true) as
select u.id as unit_id, u.hoa_id, u.label,
  coalesce((select sum(e.amount_cents) from public.ledger_entries e where e.unit_id = u.id), 0)::integer as balance_cents,
  coalesce((select sum(p.amount_cents) from public.payments p where p.unit_id = u.id and p.status = 'processing'), 0)::integer as pending_cents
from public.units u;

-- ---------- Read access (RLS) ----------
create or replace function public.is_operator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.operators o where o.user_id = auth.uid())
$$;

create or replace function public.has_hoa_role(p_hoa uuid, p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_operator() or exists (
    select 1 from public.memberships m
    where m.hoa_id = p_hoa and m.user_id = auth.uid() and m.revoked_at is null and m.role = any (p_roles))
$$;

-- RLS policies run as the signed-in user, so `authenticated` must be able to call these helpers.
revoke all on function public.is_operator() from public, anon;
revoke all on function public.has_hoa_role(uuid, public.member_role[]) from public, anon;
grant execute on function public.is_operator() to authenticated;
grant execute on function public.has_hoa_role(uuid, public.member_role[]) to authenticated;

do $$
declare
  t text;
  -- Board viewers read reports and the ledger; treasurers also read members and settings.
  board_tables text[] := array['hoas', 'units', 'owners', 'unit_ownerships', 'payments', 'refunds', 'ledger_entries', 'exceptions'];
  treasurer_tables text[] := array['memberships', 'invitations', 'dues_schedules', 'late_fee_policies', 'roster_imports',
                                   'opening_balance_approvals', 'notices', 'audit_log'];
  operator_tables text[] := array['operators', 'stripe_events', 'balance_link_tokens', 'time_logs'];
begin
  foreach t in array board_tables || treasurer_tables || operator_tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
  foreach t in array board_tables loop
    execute format($p$create policy read_board on public.%I for select to authenticated using (
      public.has_hoa_role(%s, array['treasurer','board_viewer']::public.member_role[]))$p$,
      t, case when t = 'hoas' then 'id' else 'hoa_id' end);
  end loop;
  foreach t in array treasurer_tables loop
    execute format($p$create policy read_treasurer on public.%I for select to authenticated using (
      public.has_hoa_role(hoa_id, array['treasurer']::public.member_role[]))$p$, t);
  end loop;
  foreach t in array operator_tables loop
    execute format('create policy read_operator on public.%I for select to authenticated using (public.is_operator())', t);
  end loop;
end $$;

-- People can always see their own memberships and open invitations (to pick an HOA, to accept).
create policy read_own_memberships on public.memberships for select to authenticated using (user_id = auth.uid());
create policy read_own_invitations on public.invitations for select to authenticated using (user_id = auth.uid());
-- An invitee may read the name of the HOA that invited them.
create policy read_invited_hoa on public.hoas for select to authenticated using (
  exists (select 1 from public.invitations i where i.hoa_id = hoas.id and i.user_id = auth.uid()
          and i.accepted_at is null and i.cancelled_at is null));

revoke all on public.unit_balances from anon;
grant select on public.unit_balances to authenticated;
