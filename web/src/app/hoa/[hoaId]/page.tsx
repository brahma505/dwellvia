import type { Metadata } from "next";
import Link from "next/link";
import { formatCents } from "@/lib/money";
import { setupStatus, todayIn } from "@/modules/onboarding";
import { monthly } from "@/modules/reports";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/app/_ui/ActionForm";
import { BOARD, guard, Mark, Notice, Page } from "@/app/_ui/shell";
import { runDuesJobNow } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Overview" };

export default async function Overview({ params }: PageProps<"/hoa/[hoaId]">) {
  const { hoaId } = await params;
  const access = await guard(hoaId, BOARD);
  const canEdit = access.role !== "board_viewer";
  const { data: hoa } = await createAdminClient().from("hoas").select("timezone").eq("id", hoaId).single();
  const today = todayIn(hoa?.timezone ?? "America/New_York");
  const [status, r] = await Promise.all([setupStatus(hoaId), monthly(hoaId, today.slice(0, 7), today)]);
  const setupDone = status.homes > 0 && status.balancesApprovedAt && status.schedule;

  const total = r.collectedCents + r.clearingCents + r.stillDueCents;
  const pct = (c: number) => (total > 0 ? `${((c / total) * 100).toFixed(1)}%` : "0%");

  return (
    <Page access={access} current="overview">
      <h1 className="dv-h1">{access.hoaName}</h1>
      <p className="dv-muted">{status.homes} homes. Today is {today} on the HOA&apos;s calendar.</p>

      {canEdit && !setupDone && (
        <section className="dv-section">
          <div className="dv-section__head"><h2 className="dv-h2">Set up</h2></div>
          <ul className="dv-checklist">
            <li className={status.homes > 0 ? "" : "is-todo"}><span><strong>Import the owner roster</strong>A CSV of lots, owners, emails and current balances.</span>
              {status.homes > 0 ? <span className="dv-muted">{status.homes} homes</span> : <Link className="dv-link" href={`/hoa/${hoaId}/setup`}>Import</Link>}</li>
            <li className={status.balancesApprovedAt ? "" : "is-todo"}><span><strong>Approve opening balances</strong>Only the treasurer can approve them.</span>
              {status.balancesApprovedAt ? <span className="dv-muted">Approved</span> : <Link className="dv-link" href={`/hoa/${hoaId}/setup`}>Review</Link>}</li>
            <li className={status.schedule ? "" : "is-todo"}><span><strong>Set the dues schedule</strong>Amount, how often, and the first due date.</span>
              {status.schedule ? <span className="dv-muted">{formatCents(status.schedule.amount_cents)} {status.schedule.frequency}</span> : <Link className="dv-link" href={`/hoa/${hoaId}/setup`}>Set</Link>}</li>
          </ul>
        </section>
      )}

      <section className="dv-section" aria-labelledby="money">
        <div className="dv-section__head"><h2 className="dv-h2" id="money">Dues</h2><span className="dv-muted dv-small">Everything owed, as of today</span></div>
        {total === 0 ? <p className="dv-muted">Nothing has been charged yet.</p> : (
          <>
            <div className="dv-bar" role="img"
              aria-label={`${formatCents(r.collectedCents)} collected this month, ${formatCents(r.clearingCents)} clearing, ${formatCents(r.stillDueCents)} still due`}>
              <div className="dv-bar__seg dv-bar__seg--paid" style={{ width: pct(r.collectedCents) }} />
              <div className="dv-bar__seg dv-bar__seg--clearing" style={{ width: pct(r.clearingCents) }} />
              <div className="dv-bar__seg dv-bar__seg--due" style={{ flex: 1 }} />
            </div>
            <ul className="dv-legend">
              <li><Mark kind="paid">Collected this month</Mark><span className="dv-legend__amount">{formatCents(r.collectedCents)}</span><span className="dv-legend__count">{r.collectedHomes} homes</span></li>
              <li><Mark kind="clearing">Clearing</Mark><span className="dv-legend__amount">{formatCents(r.clearingCents)}</span><span className="dv-legend__count">{r.clearingHomes} homes</span></li>
              <li><Mark kind="due">Still due</Mark><span className="dv-legend__amount">{formatCents(r.stillDueCents)}</span><span className="dv-legend__count">{r.behind.length} homes</span></li>
            </ul>
          </>
        )}
      </section>

      <section className="dv-section" aria-labelledby="needs">
        <h2 className="dv-h2" id="needs" style={{ marginBottom: 16 }}>Needs you</h2>
        {r.openExceptions.length === 0 && r.unconfirmedChecks.length === 0 ? (
          <Notice tone="done" title="Nothing needs you right now" />
        ) : (
          <div className="dv-stack">
            {r.openExceptions.map((e) => <Notice key={e.id} tone="problem" title={e.summary} />)}
            {r.unconfirmedChecks.length > 0 && (
              <Notice title={`${r.unconfirmedChecks.length} check ${r.unconfirmedChecks.length === 1 ? "deposit" : "deposits"} to confirm (${formatCents(r.unconfirmedChecks.reduce((s, c) => s + c.amountCents, 0))})`}>
                <p>Confirm them once they show in the bank account. <Link className="dv-link" href={`/hoa/${hoaId}/report`}>Confirm deposits</Link></p>
              </Notice>
            )}
          </div>
        )}
      </section>

      {canEdit && setupDone && (
        <section className="dv-section">
          <h2 className="dv-h2">Dues job</h2>
          <p className="dv-muted">Runs every morning: posts dues that are due, emails notices, and adds late fees only as your policy says. Running it again never charges twice.</p>
          <ActionForm action={runDuesJobNow.bind(null, hoaId)} submitLabel="Run today's dues job now" variant="secondary" pendingLabel="Running…" />
        </section>
      )}
    </Page>
  );
}
