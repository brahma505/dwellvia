import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { formatCents } from "@/lib/money";
import { ownerView } from "@/modules/balance-links";
import { gatewayMode } from "@/modules/payments";
import { ActionForm } from "@/app/_ui/ActionForm";
import { formatDate, Mark, Notice } from "@/app/_ui/shell";
import { pay, testSettle } from "./actions";
import { ownerLink } from "./owner";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Your balance", referrer: "no-referrer", robots: { index: false } };

const entryText: Record<string, string> = {
  charge: "Dues", late_fee: "Late fee", payment: "Payment", payment_reversal: "Payment returned",
  credit: "Credit", adjustment: "Adjustment",
};

export default async function OwnerBalance({ searchParams }: PageProps<"/b">) {
  const link = await ownerLink();
  if (link.status !== "ok") redirect("/b/expired");
  const { paid } = await searchParams;
  const v = await ownerView(link.unitId);
  const clearingCents = v.processing.reduce((s, p) => s + p.amount_cents, 0);
  const lastCharge = v.entries.find((e) => e.kind === "charge");
  const testMode = gatewayMode() === "test";

  return (
    <main className="dv-narrow" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <div className="dv-owner-top"><strong>{v.hoaName}</strong><span className="dv-muted">Lot {v.lot}</span></div>

      {v.payableCents > 0 ? (
        <>
          <div className="dv-plate"><div className="dv-plate__inner">
            <p className="dv-plate__label">You owe</p>
            <p className="dv-plate__amount">{formatCents(v.payableCents)}</p>
            {lastCharge && <p className="dv-plate__meta">Due {formatDate(lastCharge.effective_date, true)}</p>}
            {clearingCents > 0 && <div className="dv-plate__band"><Mark kind="clearing">{formatCents(clearingCents)} already clearing</Mark></div>}
          </div></div>
          <div style={{ marginTop: 24 }}>
            <ActionForm action={pay} submitLabel={`Pay ${formatCents(v.payableCents)}`} pendingLabel="Opening checkout…" className="dv-pay" />
            <p className="dv-hint" style={{ marginTop: 8 }}>Pay by card, or from your bank account with no fee. Bank payments take about 4 business days to clear.</p>
          </div>
        </>
      ) : clearingCents > 0 ? (
        <>
          <div className="dv-plate"><div className="dv-plate__inner">
            <p className="dv-plate__label">Payment in progress</p>
            <p className="dv-plate__amount">{formatCents(clearingCents)}</p>
            <p className="dv-plate__meta">From your bank on {formatDate(v.processing[0].created_at, true)}</p>
            <div className="dv-plate__band"><Mark kind="clearing">Clearing, usually within 4 business days</Mark></div>
          </div></div>
          <div style={{ marginTop: 24 }}>
            <Notice tone="clearing" title="Nothing more to pay right now">
              <p>You won&apos;t get reminders while this clears. If your bank sends it back, we&apos;ll email you the same day.</p>
            </Notice>
          </div>
        </>
      ) : (
        <>
          <div className="dv-plate"><div className="dv-plate__inner">
            <p className="dv-plate__label">{v.balanceCents < 0 ? "You have a credit of" : "You owe"}</p>
            <p className="dv-plate__amount">{formatCents(Math.abs(v.balanceCents))}</p>
            <p className="dv-plate__meta">{v.balanceCents < 0 ? "It comes off your next dues." : "You're all paid up."}</p>
          </div></div>
          {paid ? <div style={{ marginTop: 24 }}><Notice tone="done" title="Thank you. Your payment went through." /></div> : null}
        </>
      )}

      <h2 className="dv-h3" style={{ margin: "32px 0 12px" }}>Statement</h2>
      <ul className="dv-statement">
        {v.processing.map((p) => (
          <li key={p.id}><span className="dv-statement__date">{formatDate(p.created_at)}</span><span>Payment from your bank</span>
            <span className="dv-statement__amt">{formatCents(-p.amount_cents)}</span><Mark kind="clearing">Clearing</Mark></li>
        ))}
        {v.entries.map((e) => (
          <li key={e.id}><span className="dv-statement__date">{formatDate(e.effective_date)}</span>
            <span>{e.memo || entryText[e.kind] || e.kind}</span>
            <span className="dv-statement__amt">{formatCents(e.amount_cents)}</span>
            {e.kind === "payment" && <Mark kind="paid">Paid</Mark>}
            {e.kind === "payment_reversal" && <Mark kind="returned">Returned</Mark>}</li>
        ))}
      </ul>

      {testMode && v.processing.length > 0 && (
        <section className="dv-section" aria-labelledby="test-bank">
          <h2 className="dv-h3" id="test-bank">Test mode: what the bank does next</h2>
          <p className="dv-hint">Only in test mode. A real bank answers on its own, days later.</p>
          <div className="dv-actions">
            <ActionForm action={testSettle.bind(null, "clear")} submitLabel="Bank clears it" variant="secondary" className="" />
            <ActionForm action={testSettle.bind(null, "return")} submitLabel="Bank returns it" variant="secondary" className="" />
          </div>
        </section>
      )}

      <p className="dv-footnote">Dwellvia collects dues for {v.hoaName}. We&apos;ll never ask for your bank login or card number by email. Questions about this amount? Reply to the email this link came in.</p>
    </main>
  );
}
