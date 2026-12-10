"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseDollarsToCents } from "@/lib/money";
import { approveOpeningBalances, commitRoster, OnboardingError, previewRoster, setDuesSchedule } from "@/modules/onboarding";
import { LedgerError } from "@/modules/ledger";
import { guard, TREASURER } from "@/app/_ui/shell";
import type { ActionResult } from "@/app/_ui/ActionForm";

function message(err: unknown): string {
  if (err instanceof OnboardingError) return err.message;
  if (err instanceof LedgerError) {
    if (err.message.includes("duplicate key")) return "Opening balances were already approved.";
    if (err.message.includes("only the treasurer")) return "Only the treasurer can approve opening balances.";
  }
  console.error(err);
  return "Something went wrong. Try again.";
}

export async function uploadRoster(hoaId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  const file = formData.get("roster");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose the roster file (a .csv)." };
  let importId: string;
  try {
    ({ importId } = await previewRoster(hoaId, file.name, await file.text(), access));
  } catch (err) {
    return { error: message(err) };
  }
  redirect(`/hoa/${hoaId}/setup?import=${importId}`);
}

export async function importRoster(hoaId: string, importId: string, _prev: ActionResult): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  try {
    await commitRoster(hoaId, importId, access);
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath(`/hoa/${hoaId}`);
  redirect(`/hoa/${hoaId}/setup`);
}

export async function approveBalances(hoaId: string, importId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, ["treasurer"]); // the treasurer approves, not the operator (D6 PAY)
  const asOf = String(formData.get("asOf") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return { error: "Enter the date these balances are correct as of." };
  if (formData.get("confirm") !== "on") return { error: "Tick the box to confirm the balances match your records." };
  try {
    await approveOpeningBalances(hoaId, importId, asOf, access);
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath(`/hoa/${hoaId}`);
  redirect(`/hoa/${hoaId}/setup`);
}

const Dues = z.object({
  amount: z.string(),
  frequency: z.enum(["monthly", "quarterly", "annual"]),
  firstDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the first due date."),
});

export async function saveDues(hoaId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  const parsed = Dues.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const cents = parseDollarsToCents(parsed.data.amount);
  if (cents === null || cents <= 0) return { error: "Enter the dues amount, like 185.00." };
  try {
    await setDuesSchedule(hoaId, { amountCents: cents, frequency: parsed.data.frequency, firstDueDate: parsed.data.firstDueDate }, access);
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath(`/hoa/${hoaId}`);
  return { ok: "Dues schedule saved." };
}
