import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { OWNER_COOKIE, resolve, type ResolvedLink } from "@/modules/balance-links";

/** The owner's balance link, from the cookie the /b/[token] route set. Owners never sign in. */
export async function ownerLink(): Promise<ResolvedLink> {
  await connection(); // per-link page: never prerender past here
  const token = (await cookies()).get(OWNER_COOKIE)?.value;
  return token ? resolve(token) : { status: "unknown" };
}
