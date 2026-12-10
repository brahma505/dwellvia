import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { OWNER_COOKIE, OWNER_COOKIE_MAX_AGE } from "@/modules/balance-links";

// The emailed link. Move the token out of the URL (history, Referer) into an httpOnly cookie scoped to /b,
// then show the balance. /b resolves the token on every request, so an expired or revoked link stops working.
export async function GET(request: NextRequest, ctx: RouteContext<"/b/[token]">) {
  const { token } = await ctx.params;
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return NextResponse.redirect(new URL("/b/expired", request.url), 303);
  (await cookies()).set(OWNER_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/b", maxAge: OWNER_COOKIE_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
  const res = NextResponse.redirect(new URL("/b", request.url), 303);
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
