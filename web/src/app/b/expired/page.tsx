import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/app/_ui/ActionForm";
import { emailNewLink } from "../actions";
import { ownerLink } from "../owner";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Link expired", referrer: "no-referrer", robots: { index: false } };

export default async function LinkExpired() {
  const link = await ownerLink();
  let hoaName = "";
  let lot = "";
  if (link.status !== "unknown") {
    const { data } = await createAdminClient().from("units").select("label, hoas(name)").eq("id", link.unitId).single();
    hoaName = data?.hoas?.name ?? "";
    lot = data?.label ?? "";
  }
  return (
    <main className="dv-narrow" style={{ paddingTop: 24, paddingBottom: 48 }}>
      {hoaName && <div className="dv-owner-top"><strong>{hoaName}</strong><span className="dv-muted">Lot {lot}</span></div>}
      <h1 className="dv-h1" style={{ marginTop: 24 }}>This link has expired</h1>
      {link.status === "unknown" ? (
        <p style={{ margin: "12px 0 24px" }}>This link isn&apos;t valid. Use the newest email from your HOA, or contact your HOA treasurer for a new link.</p>
      ) : (
        <>
          <p style={{ margin: "12px 0 24px" }}>Balance links work for 30 days, so an old email can&apos;t be used to see your balance. We can email you a new one.</p>
          <ActionForm action={emailNewLink} submitLabel="Email me a new link" pendingLabel="Sending…" className="dv-pay" />
          <p className="dv-hint" style={{ marginTop: 8 }}>It goes to the email address {hoaName} has on file for Lot {lot}.</p>
        </>
      )}
      <p className="dv-footnote">Changed your email, or not the owner? Contact your HOA treasurer. Dwellvia will never ask for your bank login or card number by email.</p>
    </main>
  );
}
