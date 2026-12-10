import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { daysBetween } from "@/modules/onboarding";
import { csvCell, monthBounds, toCsv, unpaidSince } from "./compute";

// F8: the monthly board report and the ledger export. Callers authorize first (access.requireHoa).

export { unpaidSince, toCsv, csvCell, monthBounds };

export type HomeBehind = { unitId: string; lot: string; owner: string; owesCents: number; since: string; daysLate: number; overdue: boolean; lateFeeCents: number };

async function loadHoa(hoaId: string) {
  const admin = createAdminClient();
  const [units, owners, entries, payments, exceptions] = await Promise.all([
    admin.from("units").select("id, label").eq("hoa_id", hoaId),
    admin.from("unit_ownerships").select("unit_id, owners(name)").eq("hoa_id", hoaId).is("end_date", null),
    admin.from("ledger_entries").select("unit_id, kind, amount_cents, effective_date, created_at, cycle_key, memo, payment_id")
      .eq("hoa_id", hoaId).order("effective_date"),
    admin.from("payments").select("id, unit_id, method, amount_cents, status, created_at, settled_at, deposit_confirmed_at, check_number, failure_reason")
      .eq("hoa_id", hoaId),
    admin.from("exceptions").select("id, kind, summary, opened_at").eq("hoa_id", hoaId).eq("status", "open"),
  ]);
  for (const r of [units, owners, entries, payments, exceptions]) if (r.error) throw new Error(r.error.message);
  return {
    units: units.data!, entries: entries.data!, payments: payments.data!, exceptions: exceptions.data!,
    ownerByUnit: new Map(owners.data!.map((o) => [o.unit_id, o.owners?.name ?? ""])),
  };
}

/** One month's report (month = "YYYY-MM"), as of `today` (YYYY-MM-DD in the HOA's time zone). */
export async function monthly(hoaId: string, month: string, today: string) {
  const { start, end, label } = monthBounds(month);
  const d = await loadHoa(hoaId);
  const inMonth = (date: string | null) => !!date && date >= start && date < end;
  const labelByUnit = new Map(d.units.map((u) => [u.id, u.label]));

  const charges = d.entries.filter((e) => e.kind === "charge" && inMonth(e.effective_date));
  const chargedCents = charges.reduce((s, e) => s + e.amount_cents, 0);
  const collected = d.entries.filter((e) => e.kind === "payment" && inMonth(e.effective_date));
  const collectedCents = -collected.reduce((s, e) => s + e.amount_cents, 0);
  const clearing = d.payments.filter((p) => p.status === "processing");
  const clearingCents = clearing.reduce((s, p) => s + p.amount_cents, 0);

  const byUnit = new Map<string, typeof d.entries>();
  for (const e of d.entries) byUnit.set(e.unit_id, [...(byUnit.get(e.unit_id) ?? []), e]);
  const behind: HomeBehind[] = [];
  for (const u of d.units) {
    const es = byUnit.get(u.id) ?? [];
    const owes = es.reduce((s, e) => s + e.amount_cents, 0);
    if (owes <= 0) continue;
    const since = unpaidSince(es.map((e) => ({ amountCents: e.amount_cents, effectiveDate: e.effective_date, createdAt: e.created_at }))) ?? today;
    const daysLate = Math.max(0, daysBetween(since, today));
    const lateFeeCents = es.filter((e) => e.kind === "late_fee").reduce((s, e) => s + e.amount_cents, 0);
    behind.push({ unitId: u.id, lot: u.label, owner: d.ownerByUnit.get(u.id) ?? "", owesCents: owes, since, daysLate, overdue: daysLate > 30, lateFeeCents });
  }
  behind.sort((a, b) => b.daysLate - a.daysLate || b.owesCents - a.owesCents);
  const stillDueCents = behind.reduce((s, h) => s + h.owesCents, 0);

  const returned = d.payments.filter((p) => (p.status === "failed" || p.status === "disputed") && inMonth(p.created_at.slice(0, 10)))
    .map((p) => {
      const repaid = d.payments.some((q) => q.unit_id === p.unit_id && q.status === "succeeded" && q.created_at > p.created_at);
      return { id: p.id, lot: labelByUnit.get(p.unit_id ?? "") ?? "", amountCents: p.amount_cents, date: p.created_at.slice(0, 10), reason: p.failure_reason, repaid };
    });

  const online = d.payments.filter((p) => p.method !== "check" && p.status === "succeeded" && inMonth(p.settled_at?.slice(0, 10) ?? null));
  const checks = d.payments.filter((p) => p.method === "check" && inMonth(p.settled_at?.slice(0, 10) ?? null));
  const unconfirmedChecks = d.payments.filter((p) => p.method === "check" && p.status === "succeeded" && !p.deposit_confirmed_at)
    .map((p) => ({ id: p.id, lot: labelByUnit.get(p.unit_id ?? "") ?? "", amountCents: p.amount_cents, checkNumber: p.check_number, received: p.settled_at?.slice(0, 10) ?? "" }));

  return {
    month, label, today,
    homes: d.units.length,
    chargedCents, chargedHomes: new Set(charges.map((c) => c.unit_id)).size,
    collectedCents, collectedHomes: new Set(collected.map((c) => c.unit_id)).size,
    clearingCents, clearingHomes: new Set(clearing.map((c) => c.unit_id)).size,
    stillDueCents, behind, returned,
    online: { count: online.length, cents: online.reduce((s, p) => s + p.amount_cents, 0) },
    checks: {
      count: checks.length,
      cents: checks.reduce((s, p) => s + p.amount_cents, 0),
      confirmedCents: checks.filter((p) => p.deposit_confirmed_at).reduce((s, p) => s + p.amount_cents, 0),
    },
    unconfirmedChecks,
    openExceptions: d.exceptions,
  };
}

/** The full ledger as CSV, for the HOA's accountant or annual audit (J5, J7). */
export async function exportCsv(hoaId: string): Promise<string> {
  const d = await loadHoa(hoaId);
  const labelByUnit = new Map(d.units.map((u) => [u.id, u.label]));
  const payById = new Map(d.payments.map((p) => [p.id, p]));
  const header = ["Date", "Lot", "Owner", "Type", "Amount", "Cycle", "Memo", "Payment method", "Payment status", "Posted at"];
  const rows = d.entries.map((e) => {
    const p = e.payment_id ? payById.get(e.payment_id) : undefined;
    return [e.effective_date, labelByUnit.get(e.unit_id) ?? "", d.ownerByUnit.get(e.unit_id) ?? "", e.kind,
      (e.amount_cents / 100).toFixed(2), e.cycle_key ?? "", e.memo, p?.method ?? "", p?.status ?? "", e.created_at];
  });
  return toCsv([header, ...rows]);
}
