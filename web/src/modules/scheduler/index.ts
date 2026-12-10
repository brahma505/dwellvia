import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { escapeHtml, sendMail } from "@/lib/mail";
import { formatCents } from "@/lib/money";
import * as ledger from "@/modules/ledger";
import * as balanceLinks from "@/modules/balance-links";
import { activeLateFeePolicy, cyclesDue, daysBetween, lateFeeCents, todayIn, toRule } from "@/modules/onboarding";
import { unpaidSince } from "@/modules/reports";

// Daily jobs (ARCHITECTURE.md §7, D6 JOBS). Every step is idempotent: unique keys on charges, late fees
// and notices make a rerun, an overlapping run or a catch-up after a missed day post nothing twice.

export type DailyResult = { hoaId: string; chargesPosted: number; noticesSent: number; lateFeesPosted: number; skipped?: string };

export async function runDaily(now: Date = new Date()): Promise<DailyResult[]> {
  const { data: hoas } = await createAdminClient().from("hoas").select("id");
  const results: DailyResult[] = [];
  for (const h of hoas ?? []) results.push(await runDailyForHoa(h.id, now));
  console.info(JSON.stringify({ msg: "daily job finished", hoas: results.length, results }));
  return results;
}

export async function runDailyForHoa(hoaId: string, now: Date = new Date()): Promise<DailyResult> {
  const admin = createAdminClient();
  const [{ data: hoa }, { data: schedule }, { data: approval }, { data: units }] = await Promise.all([
    admin.from("hoas").select("name, timezone, sends_paused").eq("id", hoaId).single(),
    admin.from("dues_schedules").select("amount_cents, frequency, first_due_date").eq("hoa_id", hoaId).eq("active", true).maybeSingle(),
    admin.from("opening_balance_approvals").select("approved_at").eq("hoa_id", hoaId).maybeSingle(),
    admin.from("units").select("id, label").eq("hoa_id", hoaId),
  ]);
  const result: DailyResult = { hoaId, chargesPosted: 0, noticesSent: 0, lateFeesPosted: 0 };
  if (!hoa || !schedule) return { ...result, skipped: "no dues schedule" };
  if (!approval) return { ...result, skipped: "opening balances not approved" };
  const today = todayIn(hoa.timezone, now);
  // Opening balances cover everything due before approval; charges start from the approval date.
  const from = todayIn(hoa.timezone, new Date(approval.approved_at)); // the approval day on the HOA's calendar, like today
  const cycles = cyclesDue({ frequency: schedule.frequency, firstDueDate: schedule.first_due_date }, from, today);

  for (const cycle of cycles) {
    for (const u of units ?? []) {
      const posted = await ledger.postCharge({
        hoaId, unitId: u.id, amountCents: schedule.amount_cents, dueDate: cycle.dueDate,
        cycleKey: cycle.cycleKey, memo: cycle.label, actorUserId: null,
      });
      if (posted) result.chargesPosted++;
      if (!hoa.sends_paused && (await sendDuesNotice(hoaId, hoa.name, u.id, u.label, cycle.cycleKey, cycle.label))) {
        result.noticesSent++;
      }
    }
  }
  result.lateFeesPosted = await applyLateFees(hoaId, today);
  return result;
}

/** One dues notice per unit per cycle; the unique key on notices stops a second send. */
async function sendDuesNotice(hoaId: string, hoaName: string, unitId: string, lot: string, cycleKey: string, label: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: own } = await admin.from("unit_ownerships").select("owner_id, owners(email)").eq("unit_id", unitId).is("end_date", null).maybeSingle();
  const email = own?.owners?.email;
  if (!own || !email) return false;
  const subject = `${hoaName}: ${label} for Lot ${lot}`;
  const { data: claimed, error } = await admin.from("notices").insert({
    hoa_id: hoaId, unit_id: unitId, owner_id: own.owner_id, kind: "dues", cycle_key: cycleKey, step: 0,
    to_email: email, subject, status: "queued",
  }).select("id").maybeSingle();
  if (error?.code === "23505") return false; // already sent for this cycle
  if (error || !claimed) throw new Error(error?.message ?? "could not queue notice");
  try {
    const due = ledger.payableCents(await ledger.balance(unitId));
    const { url } = await balanceLinks.issue(hoaId, unitId);
    const { messageId } = await sendMail({
      to: email, subject,
      text: `${label} are due. You owe ${formatCents(due)} in total.\n\nSee your balance and pay: ${url}\n\nThis link works for ${balanceLinks.LINK_DAYS} days. Dwellvia collects dues for ${hoaName} and will never ask for your bank login or card number by email.`,
      html: `<p>${escapeHtml(label)} are due. You owe <strong>${formatCents(due)}</strong> in total.</p><p><a href="${escapeHtml(url)}">See your balance and pay</a></p><p style="color:#4e5d55">This link works for ${balanceLinks.LINK_DAYS} days. Dwellvia collects dues for ${escapeHtml(hoaName)} and will never ask for your bank login or card number by email.</p>`,
    });
    await admin.from("notices").update({ status: "sent", sent_at: new Date().toISOString(), provider_message_id: messageId }).eq("id", claimed.id);
    return true;
  } catch (err) {
    await admin.from("notices").update({ status: "failed" }).eq("id", claimed.id);
    console.error(JSON.stringify({ msg: "dues notice failed", hoa_id: hoaId, unit_id: unitId, error: String(err) }));
    return false;
  }
}

/** LATE-1: one late fee per overdue charge, only as the active written policy says. No policy, no fees. */
async function applyLateFees(hoaId: string, today: string): Promise<number> {
  const policyRow = await activeLateFeePolicy(hoaId);
  if (!policyRow) return 0;
  const policy = toRule(policyRow);
  const admin = createAdminClient();
  const [{ data: entries }, { data: notices }] = await Promise.all([
    admin.from("ledger_entries").select("unit_id, kind, amount_cents, effective_date, created_at, cycle_key").eq("hoa_id", hoaId),
    admin.from("notices").select("unit_id, cycle_key, status").eq("hoa_id", hoaId).eq("kind", "dues"),
  ]);
  const byUnit = new Map<string, NonNullable<typeof entries>>();
  for (const e of entries ?? []) byUnit.set(e.unit_id, [...(byUnit.get(e.unit_id) ?? []), e]);
  let posted = 0;
  for (const [unitId, es] of byUnit) {
    // Never charge a fee while enough money to cover the balance is on its way (ACH-1).
    if (ledger.payableCents(await ledger.balance(unitId)) <= 0) continue;
    const since = unpaidSince(es.map((e) => ({ amountCents: e.amount_cents, effectiveDate: e.effective_date, createdAt: e.created_at })));
    if (!since) continue;
    const overdueCharge = es.find((e) => e.kind === "charge" && e.effective_date === since);
    if (!overdueCharge?.cycle_key) continue; // opening balances don't get fees
    const delivered = (notices ?? []).some((n) => n.unit_id === unitId && n.cycle_key === overdueCharge.cycle_key && n.status === "sent");
    const fee = lateFeeCents(policy, { overdueCents: overdueCharge.amount_cents, daysLate: daysBetween(since, today), noticeDelivered: delivered });
    if (fee <= 0) continue;
    const added = await ledger.postLateFee({
      hoaId, unitId, amountCents: fee, onDate: today, cycleKey: overdueCharge.cycle_key,
      memo: `Late fee (policy of ${policyRow.adopted_on})`,
    });
    if (added) posted++;
  }
  return posted;
}

export function cronAuthorized(authorization: string | null): boolean {
  const secret = env().CRON_SECRET;
  return !!secret && authorization === `Bearer ${secret}`;
}
