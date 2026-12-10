"use server";

import { revalidatePath } from "next/cache";
import { parseDollarsToCents } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import * as ledger from "@/modules/ledger";
import * as balanceLinks from "@/modules/balance-links";
import { guard, TREASURER } from "@/app/_ui/shell";
import type { ActionResult } from "@/app/_ui/ActionForm";

export async function recordCheck(hoaId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  const unitId = String(formData.get("unitId") ?? "");
  const cents = parseDollarsToCents(String(formData.get("amount") ?? ""));
  const receivedOn = String(formData.get("receivedOn") ?? "");
  if (!unitId) return { error: "Choose the home the check is for." };
  if (cents === null || cents <= 0) return { error: "Enter the check amount, like 185.00." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) return { error: "Enter the date you received the check." };
  try {
    await ledger.recordCheck({
      hoaId, unitId, amountCents: cents, receivedOn, actorUserId: access.userId,
      checkNumber: String(formData.get("checkNumber") ?? "").slice(0, 30),
    });
  } catch (err) {
    console.error(err);
    return { error: "The check could not be recorded. Try again." };
  }
  revalidatePath(`/hoa/${hoaId}`, "layout");
  return { ok: "Check recorded. Confirm the deposit on the report once it shows in the bank." };
}

export async function sendBalanceLink(hoaId: string, unitId: string, _prev: ActionResult): Promise<ActionResult> {
  await guard(hoaId, TREASURER);
  const { data: unit } = await createAdminClient().from("units").select("id").eq("id", unitId).eq("hoa_id", hoaId).maybeSingle();
  if (!unit) return { error: "That home was not found." };
  const sent = await balanceLinks.sendLink(hoaId, unitId);
  revalidatePath(`/hoa/${hoaId}/homes`);
  return sent ? { ok: "Sent." } : { error: "Not sent: no email on file, or 3 links already went out today." };
}

export async function sendLinksToAllWhoOwe(hoaId: string, _prev: ActionResult): Promise<ActionResult> {
  await guard(hoaId, TREASURER);
  const { data: owing } = await createAdminClient().from("unit_balances").select("unit_id, balance_cents, pending_cents").eq("hoa_id", hoaId);
  let sent = 0;
  for (const u of owing ?? []) {
    if (!u.unit_id) continue;
    if (ledger.payableCents({ balanceCents: u.balance_cents ?? 0, pendingCents: u.pending_cents ?? 0 }) <= 0) continue;
    if (await balanceLinks.sendLink(hoaId, u.unit_id)) sent++;
  }
  revalidatePath(`/hoa/${hoaId}/homes`);
  return { ok: `Sent ${sent} ${sent === 1 ? "link" : "links"}.` };
}
