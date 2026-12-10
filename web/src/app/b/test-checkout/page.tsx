import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatCents } from "@/lib/money";
import { ownerView } from "@/modules/balance-links";
import { gatewayMode } from "@/modules/payments";
import { ActionForm } from "@/app/_ui/ActionForm";
import { Notice } from "@/app/_ui/shell";
import { testPay } from "../actions";
import { ownerLink } from "../owner";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Test checkout", robots: { index: false } };

/** Stands in for Stripe Checkout when no Stripe key is set. Never available in production. */
export default async function TestCheckout() {
  if (gatewayMode() !== "test") notFound();
  const link = await ownerLink();
  if (link.status !== "ok") redirect("/b/expired");
  const v = await ownerView(link.unitId);
  if (v.payableCents <= 0) redirect("/b");
  return (
    <main className="dv-narrow" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <Notice tone="clearing" title="Test checkout: no real money moves">
        Dwellvia runs without a Stripe key here, so this page plays Stripe&apos;s part. The payment goes through the same ledger path as a real one.
      </Notice>
      <h1 className="dv-h1" style={{ marginTop: 24 }}>Pay {formatCents(v.payableCents)}</h1>
      <p className="dv-muted">{v.hoaName} dues, Lot {v.lot}</p>
      <div className="dv-stack" style={{ marginTop: 24 }}>
        <ActionForm action={testPay.bind(null, "card")} submitLabel="Pay by card (succeeds now)" pendingLabel="Paying…" className="dv-pay" />
        <ActionForm action={testPay.bind(null, "ach")} submitLabel="Pay from bank account (clears later)" variant="secondary" pendingLabel="Paying…" className="dv-pay" />
      </div>
      <p className="dv-footnote"><Link className="dv-link" href="/b">Back to your balance</Link></p>
    </main>
  );
}
