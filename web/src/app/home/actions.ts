"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { AccessError, invite, isOperator, requireViewer } from "@/modules/access";
import type { ActionResult } from "@/app/_ui/ActionForm";

const NewHoa = z.object({
  name: z.string().trim().min(2, "Enter the HOA's name.").max(200),
  state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use the two-letter state code, like OR."),
  timezone: z.string().trim().min(3),
  treasurerEmail: z.email("Enter the treasurer's email address."),
});

/** J1, operator only: create an HOA and invite its treasurer. */
export async function createHoa(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!(await isOperator(viewer.userId))) return { error: "Only Dwellvia staff can add an HOA." };
  const parsed = NewHoa.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, state, timezone, treasurerEmail } = parsed.data;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    return { error: "That time zone isn't recognised." };
  }
  const admin = createAdminClient();
  const { data: hoa, error } = await admin.from("hoas").insert({ name, state, timezone }).select("id").single();
  if (error) return { error: error.message };
  try {
    await invite({ hoaId: hoa.id, hoaName: name, email: treasurerEmail, role: "treasurer", actor: viewer });
  } catch (err) {
    return { error: err instanceof AccessError ? err.message : "The HOA was created, but the invitation could not be sent." };
  }
  await admin.from("audit_log").insert({ actor_user_id: viewer.userId, hoa_id: hoa.id, action: "console.create_hoa", entity: "hoas", entity_id: hoa.id });
  redirect(`/hoa/${hoa.id}`);
}
