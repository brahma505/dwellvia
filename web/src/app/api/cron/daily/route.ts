import { cronAuthorized, runDaily } from "@/modules/scheduler";

// The daily dues job (posts charges, emails notices, applies late fees). Vercel sends
// `Authorization: Bearer $CRON_SECRET`; without CRON_SECRET set, the route refuses every call.
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"))) return new Response("Unauthorized", { status: 401 });
  const results = await runDaily();
  return Response.json({ ok: true, results });
}
