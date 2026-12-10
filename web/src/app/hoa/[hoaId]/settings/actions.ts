"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseDollarsToCents } from "@/lib/money";
import { OnboardingError, setLateFeePolicy, turnOffLateFees } from "@/modules/onboarding";
import { createOnboardingLink, PaymentsError } from "@/modules/payments";
import { guard, TREASURER } from "@/app/_ui/shell";
import type { ActionResult } from "@/app/_ui/ActionForm";

export async function saveLateFeePolicy(hoaId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  const f = (k: string) => String(formData.get(k) ?? "").trim();
  const feeType = f("feeType") === "percent" ? "percent" : "flat";
  const graceDays = Number.parseInt(f("graceDays"), 10);
  if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > 365) return { error: "Enter the grace period in days (0 to 365)." };
  const feeCents = feeType === "flat" ? parseDollarsToCents(f("feeAmount")) : null;
  const pct = feeType === "percent" ? Number.parseFloat(f("feePercent")) : NaN;
  const feeBps = feeType === "percent" && Number.isFinite(pct) ? Math.round(pct * 100) : null;
  const maxFeeCents = f("maxFee") ? parseDollarsToCents(f("maxFee")) : null;
  if (f("maxFee") && maxFeeCents === null) return { error: "Enter the maximum fee as an amount, like 50.00." };
  try {
    await setLateFeePolicy(hoaId, {
      feeType, feeCents, feeBps, graceDays, maxFeeCents,
      onlyAfterNoticeDelivered: formData.get("afterNotice") === "on",
      sourceDocumentName: f("sourceDocumentName"), adoptedOn: f("adoptedOn"), noticeWording: f("noticeWording"),
    }, access);
  } catch (err) {
    if (err instanceof OnboardingError) return { error: err.message };
    throw err;
  }
  revalidatePath(`/hoa/${hoaId}/settings`);
  return { ok: "Late-fee policy saved. It applies from the next daily run." };
}

export async function lateFeesOff(hoaId: string, _prev: ActionResult): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  await turnOffLateFees(hoaId, access);
  revalidatePath(`/hoa/${hoaId}/settings`);
  return { ok: "Late fees are off. No new late fees will be added." };
}

export async function connectStripe(hoaId: string, _prev: ActionResult): Promise<ActionResult> {
  await guard(hoaId, ["treasurer"]);
  let url: string;
  try {
    url = await createOnboardingLink(hoaId);
  } catch (err) {
    if (err instanceof PaymentsError) return { error: err.message };
    throw err;
  }
  redirect(url);
}
