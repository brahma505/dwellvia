import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/database.types";
import * as ledger from "@/modules/ledger";
import type { Viewer } from "@/modules/access";
import { parseRoster, type ParsedRoster, type RosterRow } from "./roster";
import { cyclesDue, daysBetween, lateFeeCents, todayIn, type DuesCycle, type Frequency, type LateFeePolicy } from "./rules";

// F1: roster import → opening balances (approved by the treasurer) → dues schedule → late-fee policy.

export { parseRoster, cyclesDue, lateFeeCents, daysBetween, todayIn };
export type { ParsedRoster, RosterRow, DuesCycle, Frequency, LateFeePolicy };

export class OnboardingError extends Error {}

type StoredImport = { rows: RosterRow[]; problems: ParsedRoster["problems"] };

/** Step 1: parse and store the upload. Nothing is created until the treasurer commits it. */
export async function previewRoster(hoaId: string, fileName: string, text: string, actor: Viewer) {
  if (text.length > 2_000_000) throw new OnboardingError("That file is too large. Rosters are usually under 100 KB.");
  const parsed = parseRoster(text);
  const hash = createHash("sha256").update(text).digest("hex");
  const { data, error } = await createAdminClient().from("roster_imports").insert({
    hoa_id: hoaId, uploaded_by: actor.userId, file_name: fileName.slice(0, 200), file_hash: hash,
    rows: parsed as unknown as NonNullable<Json>,
  }).select("id").single();
  if (error) throw new OnboardingError(error.message);
  return { importId: data.id, ...parsed };
}

async function loadImport(hoaId: string, importId: string) {
  const { data } = await createAdminClient().from("roster_imports")
    .select("id, rows, file_hash, file_name, committed_at").eq("id", importId).eq("hoa_id", hoaId).single();
  if (!data) throw new OnboardingError("That upload was not found.");
  return { ...data, parsed: data.rows as unknown as StoredImport };
}

export async function getImport(hoaId: string, importId: string) {
  return loadImport(hoaId, importId);
}

/** Step 2: create the homes and owners. Allowed once per HOA, and only for an upload with no problems. */
export async function commitRoster(hoaId: string, importId: string, actor: Viewer): Promise<number> {
  const admin = createAdminClient();
  const imp = await loadImport(hoaId, importId);
  if (imp.committed_at) throw new OnboardingError("This roster was already imported.");
  if (imp.parsed.problems.length) throw new OnboardingError("Fix the rows with problems and upload the file again.");
  const { count } = await admin.from("units").select("id", { count: "exact", head: true }).eq("hoa_id", hoaId);
  if ((count ?? 0) > 0) throw new OnboardingError("This HOA already has homes. Adding homes later isn't in this version.");

  const { data: units, error: uErr } = await admin.from("units")
    .insert(imp.parsed.rows.map((r) => ({ hoa_id: hoaId, label: r.lot, address: r.address })))
    .select("id, label");
  if (uErr) throw new OnboardingError(uErr.message);
  const { data: owners, error: oErr } = await admin.from("owners")
    .insert(imp.parsed.rows.map((r) => ({ hoa_id: hoaId, name: r.ownerName, email: r.email })))
    .select("id");
  if (oErr) throw new OnboardingError(oErr.message);
  const unitByLot = new Map(units.map((u) => [u.label, u.id]));
  const { error: lErr } = await admin.from("unit_ownerships").insert(imp.parsed.rows.map((r, i) => ({
    hoa_id: hoaId, unit_id: unitByLot.get(r.lot)!, owner_id: owners[i].id,
  })));
  if (lErr) throw new OnboardingError(lErr.message);
  await admin.from("roster_imports").update({ committed_at: new Date().toISOString() }).eq("id", importId);
  await admin.from("audit_log").insert({ actor_user_id: actor.userId, hoa_id: hoaId, action: "onboarding.commit_roster",
    entity: "roster_imports", entity_id: importId, details: { homes: units.length } });
  return units.length;
}

/** Step 3: the treasurer approves the opening balances from the committed roster (D6 PAY). */
export async function approveOpeningBalances(hoaId: string, importId: string, asOf: string, actor: Viewer) {
  const imp = await loadImport(hoaId, importId);
  if (!imp.committed_at) throw new OnboardingError("Import the roster before approving its balances.");
  const { data: units } = await createAdminClient().from("units").select("id, label").eq("hoa_id", hoaId);
  const unitByLot = new Map((units ?? []).map((u) => [u.label, u.id]));
  const balances = imp.parsed.rows.map((r) => ({ unit_id: unitByLot.get(r.lot)!, cents: r.balanceCents }));
  if (balances.some((b) => !b.unit_id)) throw new OnboardingError("Some homes from the roster are missing.");
  return ledger.approveOpeningBalances({ hoaId, rosterImportId: importId, balances, asOf, actorUserId: actor.userId });
}

export async function setDuesSchedule(hoaId: string, args: { amountCents: number; frequency: Frequency; firstDueDate: string }, actor: Viewer) {
  if (!Number.isSafeInteger(args.amountCents) || args.amountCents <= 0) throw new OnboardingError("Enter the dues amount.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.firstDueDate)) throw new OnboardingError("Enter the first due date.");
  const admin = createAdminClient();
  await admin.from("dues_schedules").update({ active: false }).eq("hoa_id", hoaId).eq("active", true);
  const { error } = await admin.from("dues_schedules").insert({
    hoa_id: hoaId, amount_cents: args.amountCents, frequency: args.frequency, first_due_date: args.firstDueDate,
  });
  if (error) throw new OnboardingError(error.message);
  await admin.from("audit_log").insert({ actor_user_id: actor.userId, hoa_id: hoaId, action: "onboarding.set_dues",
    entity: "dues_schedules", details: { ...args } });
}

export type PolicyInput = LateFeePolicy & { sourceDocumentName: string; adoptedOn: string; noticeWording: string };

/** LATE-1: replaces the active policy. The written policy is required; without it there are no fees. */
export async function setLateFeePolicy(hoaId: string, p: PolicyInput, actor: Viewer) {
  if (!p.sourceDocumentName.trim()) throw new OnboardingError("Name the board's written policy document.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.adoptedOn)) throw new OnboardingError("Enter the date the board adopted the policy.");
  if (!p.noticeWording.trim()) throw new OnboardingError("Add the wording for the late notice, in the policy's own words.");
  if (p.feeType === "flat" && !(p.feeCents && p.feeCents > 0)) throw new OnboardingError("Enter the fee amount.");
  if (p.feeType === "percent" && !(p.feeBps && p.feeBps > 0 && p.feeBps <= 10000)) throw new OnboardingError("Enter a percentage between 0 and 100.");
  const admin = createAdminClient();
  await turnOffLateFees(hoaId, actor, false);
  const { error } = await admin.from("late_fee_policies").insert({
    hoa_id: hoaId, source_document_name: p.sourceDocumentName.trim(), adopted_on: p.adoptedOn, grace_days: p.graceDays,
    fee_type: p.feeType, fee_cents: p.feeType === "flat" ? p.feeCents : null, fee_bps: p.feeType === "percent" ? p.feeBps : null,
    max_fee_cents: p.maxFeeCents, only_after_notice_delivered: p.onlyAfterNoticeDelivered,
    notice_wording: p.noticeWording.trim(), approved_by_user_id: actor.userId,
  });
  if (error) throw new OnboardingError(error.message);
  await admin.from("audit_log").insert({ actor_user_id: actor.userId, hoa_id: hoaId, action: "onboarding.set_late_fee_policy",
    entity: "late_fee_policies", details: { fee_type: p.feeType, fee_cents: p.feeCents, fee_bps: p.feeBps, grace_days: p.graceDays } });
}

export async function turnOffLateFees(hoaId: string, actor: Viewer, log = true) {
  const admin = createAdminClient();
  await admin.from("late_fee_policies").update({ superseded_at: new Date().toISOString() }).eq("hoa_id", hoaId).is("superseded_at", null);
  if (log) await admin.from("audit_log").insert({ actor_user_id: actor.userId, hoa_id: hoaId, action: "onboarding.late_fees_off", entity: "late_fee_policies" });
}

export async function activeLateFeePolicy(hoaId: string) {
  const { data } = await createAdminClient().from("late_fee_policies").select("*").eq("hoa_id", hoaId).is("superseded_at", null).maybeSingle();
  return data;
}

export function toRule(row: NonNullable<Awaited<ReturnType<typeof activeLateFeePolicy>>>): LateFeePolicy {
  return { graceDays: row.grace_days, feeType: row.fee_type, feeCents: row.fee_cents, feeBps: row.fee_bps,
    maxFeeCents: row.max_fee_cents, onlyAfterNoticeDelivered: row.only_after_notice_delivered };
}

/** What setup steps remain, for the overview's "Set up" checklist. */
export async function setupStatus(hoaId: string) {
  const admin = createAdminClient();
  const [{ count: homes }, { data: approval }, { data: schedule }, { data: lastImport }] = await Promise.all([
    admin.from("units").select("id", { count: "exact", head: true }).eq("hoa_id", hoaId),
    admin.from("opening_balance_approvals").select("approved_at").eq("hoa_id", hoaId).maybeSingle(),
    admin.from("dues_schedules").select("amount_cents, frequency, first_due_date").eq("hoa_id", hoaId).eq("active", true).maybeSingle(),
    admin.from("roster_imports").select("id, committed_at").eq("hoa_id", hoaId).not("committed_at", "is", null)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return {
    homes: homes ?? 0,
    committedImportId: lastImport?.id ?? null,
    balancesApprovedAt: approval?.approved_at ?? null,
    schedule: schedule ?? null,
  };
}
