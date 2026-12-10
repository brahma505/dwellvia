"use server";

import { revalidatePath } from "next/cache";
import { runDailyForHoa } from "@/modules/scheduler";
import { guard, TREASURER } from "@/app/_ui/shell";
import type { ActionResult } from "@/app/_ui/ActionForm";

/** Runs today's dues job for this HOA now (the same job Vercel Cron runs daily). Safe to repeat. */
export async function runDuesJobNow(hoaId: string, _prev: ActionResult): Promise<ActionResult> {
  await guard(hoaId, TREASURER);
  const r = await runDailyForHoa(hoaId);
  revalidatePath(`/hoa/${hoaId}`);
  if (r.skipped) return { error: `Nothing to do yet: ${r.skipped}.` };
  const parts = [
    `${r.chargesPosted} ${r.chargesPosted === 1 ? "charge" : "charges"} posted`,
    `${r.noticesSent} ${r.noticesSent === 1 ? "notice" : "notices"} sent`,
    `${r.lateFeesPosted} late ${r.lateFeesPosted === 1 ? "fee" : "fees"}`,
  ];
  return { ok: `Done: ${parts.join(", ")}.` };
}
