import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Magic-link landing (Supabase server-side auth guide): verify the token hash, set the session cookie,
// then go to `next` only if it points at this site.
export async function GET(request: NextRequest) {
  const { searchParams, origin, host } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const target = URL.parse(searchParams.get("next") ?? "/home", origin);
  const next =
    target && ["http:", "https:"].includes(target.protocol) && target.host === host && !target.pathname.startsWith("//")
      ? `${target.pathname}${target.search}`
      : "/home";

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect(next);
  }
  redirect("/login?error=link");
}
