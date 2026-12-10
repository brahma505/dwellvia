import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AccessError, getViewer, requireHoa } from "@/modules/access";
import { exportCsv } from "@/modules/reports";

// J5/J7: the full ledger for the HOA's accountant or annual audit. Treasurer and operator only; every export is logged.
export async function GET(_request: Request, ctx: RouteContext<"/api/hoas/[id]/export.csv">) {
  const { id } = await ctx.params;
  if (!(await getViewer())) return new NextResponse("Sign in first.", { status: 401 });
  let access;
  try {
    access = await requireHoa(id, ["treasurer", "operator"]);
  } catch (err) {
    if (err instanceof AccessError) return new NextResponse("Not found", { status: 404 });
    throw err;
  }
  const csv = await exportCsv(id);
  await createAdminClient().from("audit_log").insert({
    actor_user_id: access.userId, hoa_id: id, action: "reports.export_csv", entity: "ledger_entries",
  });
  const safeName = access.hoaName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "hoa";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeName}-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
