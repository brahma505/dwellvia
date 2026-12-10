"use server";

import { redirect } from "next/navigation";
import { AccessError, acceptInvitation, requireViewer } from "@/modules/access";
import type { ActionResult } from "@/app/_ui/ActionForm";

export async function accept(invitationId: string, _prev: ActionResult): Promise<ActionResult> {
  const viewer = await requireViewer();
  let hoaId: string;
  try {
    hoaId = await acceptInvitation(invitationId, viewer);
  } catch (err) {
    return { error: err instanceof AccessError ? err.message : "Something went wrong. Try again." };
  }
  redirect(`/hoa/${hoaId}`);
}
