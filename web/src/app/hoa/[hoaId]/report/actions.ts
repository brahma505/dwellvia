"use server";

import { revalidatePath } from "next/cache";
import * as ledger from "@/modules/ledger";
import { guard, TREASURER } from "@/app/_ui/shell";
import type { ActionResult } from "@/app/_ui/ActionForm";

export async function confirmDeposits(hoaId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  const ids = formData.getAll("paymentId").map(String).filter((s) => /^[0-9a-f-]{36}$/i.test(s));
  if (ids.length === 0) return { error: "Tick the deposits that show in the bank account." };
  const n = await ledger.confirmCheckDeposits(hoaId, ids, access.userId);
  revalidatePath(`/hoa/${hoaId}`, "layout");
  return { ok: `${n} ${n === 1 ? "deposit" : "deposits"} confirmed.` };
}
