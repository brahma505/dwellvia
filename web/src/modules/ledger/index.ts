import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/database.types";

// The only module that writes ledger_entries and payments (ARCHITECTURE.md §2).
// Every write goes through a `ledger` schema function, which re-checks the actor's role.

export type PaymentStatus = Database["public"]["Enums"]["payment_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];

/** A payment event in domain terms. Stripe types never reach this module. */
export type PaymentEvent = {
  hoaId: string;
  unitId: string;
  paymentIntentId: string;
  method: Exclude<PaymentMethod, "check">;
  amountCents: number;
  status: PaymentStatus;
  failureReason?: string;
};

export class LedgerError extends Error {}

function ledgerRpc() {
  return createAdminClient().schema("ledger");
}

function fail(action: string, error: { message: string } | null): never {
  throw new LedgerError(`${action} failed: ${error?.message ?? "unknown error"}`);
}

/** Posts the dues charge for one unit and cycle. Returns false if it was already posted (rerun-safe). */
export async function postCharge(args: {
  hoaId: string;
  unitId: string;
  amountCents: number;
  dueDate: string;
  cycleKey: string;
  memo: string;
  actorUserId: string | null;
}): Promise<boolean> {
  const { data, error } = await ledgerRpc().rpc("post_entry", {
    p_hoa: args.hoaId,
    p_unit: args.unitId,
    p_kind: "charge",
    p_amount_cents: args.amountCents,
    p_effective_date: args.dueDate,
    p_cycle_key: args.cycleKey,
    p_memo: args.memo,
    p_actor: args.actorUserId as string,
  });
  if (error) fail("postCharge", error);
  return data !== null;
}

/** Posts a late fee for one overdue cycle. Returns false if that cycle already has one (rerun-safe). */
export async function postLateFee(args: {
  hoaId: string;
  unitId: string;
  amountCents: number;
  onDate: string;
  cycleKey: string;
  memo: string;
}): Promise<boolean> {
  const { data, error } = await ledgerRpc().rpc("post_entry", {
    p_hoa: args.hoaId,
    p_unit: args.unitId,
    p_kind: "late_fee",
    p_amount_cents: args.amountCents,
    p_effective_date: args.onDate,
    p_cycle_key: args.cycleKey,
    p_memo: args.memo,
    p_actor: null as unknown as string, // system job
  });
  if (error) fail("postLateFee", error);
  return data !== null;
}

export async function recordPaymentEvent(event: PaymentEvent) {
  const { data, error } = await ledgerRpc().rpc("record_payment_event", {
    p_hoa: event.hoaId,
    p_unit: event.unitId,
    p_payment_intent_id: event.paymentIntentId,
    p_method: event.method,
    p_amount_cents: event.amountCents,
    p_status: event.status,
    // Always send the key: PostgREST finds functions by their argument names, and JSON drops undefined.
    p_failure_reason: (event.failureReason ?? null) as string,
  });
  if (error) fail("recordPaymentEvent", error);
  const row = data?.[0];
  if (!row) fail("recordPaymentEvent", null);
  return { paymentId: row.payment_id, applied: row.applied, previousStatus: row.previous_status };
}

export async function recordCheck(args: {
  hoaId: string;
  unitId: string;
  amountCents: number;
  checkNumber: string;
  receivedOn: string;
  actorUserId: string;
}): Promise<string> {
  const { data, error } = await ledgerRpc().rpc("record_check", {
    p_hoa: args.hoaId,
    p_unit: args.unitId,
    p_amount_cents: args.amountCents,
    p_check_number: args.checkNumber,
    p_received_on: args.receivedOn,
    p_actor: args.actorUserId,
  });
  if (error) fail("recordCheck", error);
  return data;
}

export async function confirmCheckDeposits(hoaId: string, paymentIds: string[], actorUserId: string): Promise<number> {
  const { data, error } = await ledgerRpc().rpc("confirm_check_deposits", {
    p_hoa: hoaId,
    p_payment_ids: paymentIds,
    p_actor: actorUserId,
  });
  if (error) fail("confirmCheckDeposits", error);
  return data;
}

export async function approveOpeningBalances(args: {
  hoaId: string;
  rosterImportId: string;
  balances: { unit_id: string; cents: number }[];
  asOf: string;
  actorUserId: string;
}): Promise<number> {
  const { data, error } = await ledgerRpc().rpc("approve_opening_balances", {
    p_hoa: args.hoaId,
    p_import: args.rosterImportId,
    p_balances: args.balances,
    p_as_of: args.asOf,
    p_actor: args.actorUserId,
  });
  if (error) fail("approveOpeningBalances", error);
  return data;
}

/** Balance and pending amount for one unit (server-side, used by the owner's balance page). */
export async function balance(unitId: string): Promise<{ balanceCents: number; pendingCents: number }> {
  const { data, error } = await createAdminClient()
    .from("unit_balances")
    .select("balance_cents, pending_cents")
    .eq("unit_id", unitId)
    .single();
  if (error) fail("balance", error);
  return { balanceCents: data.balance_cents ?? 0, pendingCents: data.pending_cents ?? 0 };
}

/** Amount an owner can pay now: what's due minus what's already on its way (D6 PAY). */
export function payableCents(b: { balanceCents: number; pendingCents: number }): number {
  return Math.max(0, b.balanceCents - b.pendingCents);
}
