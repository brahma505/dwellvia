"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sendLink } from "@/modules/balance-links";
import { payWithTestGateway, PaymentsError, settleTestBankPayments, startCheckout } from "@/modules/payments";
import type { ActionResult } from "@/app/_ui/ActionForm";
import { ownerLink } from "./owner";

export async function pay(_prev: ActionResult): Promise<ActionResult> {
  const link = await ownerLink();
  if (link.status !== "ok") redirect("/b/expired");
  let to: string;
  try {
    ({ redirectTo: to } = await startCheckout(link.unitId));
  } catch (err) {
    if (err instanceof PaymentsError) return { error: err.message };
    throw err;
  }
  redirect(to);
}

/** Expired link: email a fresh one to the owner on file (never to an address typed here). */
export async function emailNewLink(_prev: ActionResult): Promise<ActionResult> {
  const link = await ownerLink();
  if (link.status === "unknown") return { error: "We couldn't tell which home this was for. Contact your HOA treasurer." };
  const sent = await sendLink(link.hoaId, link.unitId);
  return sent
    ? { ok: "New link sent. Check your inbox; it can take a few minutes." }
    : { error: "We've already sent 3 links today. Use the newest email, or contact your HOA treasurer." };
}

// ---- Local test gateway only (no Stripe key, never production). payments.* refuses otherwise.

export async function testPay(method: "card" | "ach", _prev: ActionResult): Promise<ActionResult> {
  const link = await ownerLink();
  if (link.status !== "ok") redirect("/b/expired");
  try {
    await payWithTestGateway(link.hoaId, link.unitId, method);
  } catch (err) {
    if (err instanceof PaymentsError) return { error: err.message };
    throw err;
  }
  redirect(method === "card" ? "/b?paid=1" : "/b");
}

export async function testSettle(outcome: "clear" | "return", _prev: ActionResult): Promise<ActionResult> {
  const link = await ownerLink();
  if (link.status !== "ok") redirect("/b/expired");
  try {
    const n = await settleTestBankPayments(link.unitId, outcome);
    revalidatePath("/b");
    return { ok: n === 0 ? "No bank payment is clearing." : outcome === "clear" ? "The bank cleared it." : "The bank returned it." };
  } catch (err) {
    if (err instanceof PaymentsError) return { error: err.message };
    throw err;
  }
}
