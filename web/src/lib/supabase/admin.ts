import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

/**
 * Service-role client. Bypasses row-level security, so it is only used by server modules
 * after they have checked who is acting (ARCHITECTURE.md §5). `server-only` stops it from
 * ever being bundled for the browser.
 */
export function createAdminClient() {
  const e = env();
  return createClient<Database>(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type AdminClient = ReturnType<typeof createAdminClient>;
