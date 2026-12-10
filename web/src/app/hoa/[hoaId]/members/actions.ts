"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AccessError, cancelInvitation, invite, revokeMembership, startHandover } from "@/modules/access";
import { guard, TREASURER } from "@/app/_ui/shell";
import type { ActionResult } from "@/app/_ui/ActionForm";

const email = z.email("Enter an email address, like name@example.com.");

function fail(err: unknown): ActionResult {
  if (err instanceof AccessError) return { error: err.message };
  console.error(err);
  return { error: "Something went wrong. Try again." };
}

export async function inviteBoardMember(hoaId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  const parsed = email.safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await invite({ hoaId, hoaName: access.hoaName, email: parsed.data, role: "board_viewer", actor: access });
  } catch (err) { return fail(err); }
  revalidatePath(`/hoa/${hoaId}/members`);
  return { ok: `Invitation sent to ${parsed.data}.` };
}

export async function removeMember(hoaId: string, membershipId: string, _prev: ActionResult): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  try { await revokeMembership(hoaId, membershipId, access); } catch (err) { return fail(err); }
  revalidatePath(`/hoa/${hoaId}/members`);
  return { ok: "Removed." };
}

export async function cancelInvite(hoaId: string, invitationId: string, _prev: ActionResult): Promise<ActionResult> {
  const access = await guard(hoaId, TREASURER);
  try { await cancelInvitation(hoaId, invitationId, access); } catch (err) { return fail(err); }
  revalidatePath(`/hoa/${hoaId}/members`);
  return { ok: "Cancelled." };
}

/** J6: only the current treasurer starts a handover; the new treasurer accepts from the email. */
export async function handOver(hoaId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const access = await guard(hoaId, ["treasurer"]);
  const parsed = email.safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const after = formData.get("after") === "leave" ? "leave" : "stay_board_viewer";
  if (formData.get("confirm") !== "on") return { error: "Tick the box to confirm you're handing over the treasurer role." };
  try {
    await startHandover({ hoaId, hoaName: access.hoaName, toEmail: parsed.data, outgoingAfter: after, actor: access });
  } catch (err) { return fail(err); }
  revalidatePath(`/hoa/${hoaId}/members`);
  return { ok: `Sent. You stay treasurer until ${parsed.data} accepts.` };
}
