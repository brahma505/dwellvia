"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/app/_ui/ActionForm";

const SENT = "If this email belongs to a Dwellvia account, a sign-in link is on its way. It works once and expires in one hour.";

export async function requestSignInLink(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const email = z.email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { error: "Enter your email address, like name@example.com." };
  const supabase = await createClient();
  // Invite-only: no account is ever created here. The answer is the same whether or not the email
  // has an account, so this form can't be used to find out who uses Dwellvia.
  await supabase.auth.signInWithOtp({ email: email.data, options: { shouldCreateUser: false } });
  return { ok: SENT };
}
