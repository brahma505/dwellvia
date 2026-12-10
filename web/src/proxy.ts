import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/server";

// Refreshes the Supabase session cookie on signed-in pages. Authorization itself happens in each page
// and action (access.requireHoa), never here.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip static files, the owner's balance pages (no account) and machine endpoints.
  matcher: ["/((?!_next/static|_next/image|favicon|apple-touch|dwellvia-|b/|b$|api/stripe|api/cron).*)"],
};
