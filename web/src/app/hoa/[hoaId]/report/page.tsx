import type { Metadata } from "next";
import Link from "next/link";
import { formatCents } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayIn } from "@/modules/onboarding";
import { monthly } from "@/modules/reports";
import { ActionForm } from "@/app/_ui/ActionForm";
import { BOARD, formatDate, guard, Mark, Notice, Page } from "@/app/_ui/shell";
import { confirmDeposits } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Monthly report" };

function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function ReportPage({ params, searchParams }: PageProps<"/hoa/[hoaId]/report">) {
  const { hoaId } = await params;
  const { month: monthParam } = await searchParams;
  const access = await guard(hoaId, BOARD);
  const canEdit = access.role !== "board_viewer";
  const { data: hoa } = await createAdminClient().from("hoas").select("timezone").eq("id", hoaId).single();
  const today = todayIn(hoa?.timezone ?? "America/New_York");
  const month = typeof monthParam === "string" && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const r = await monthly(hoaId, month, today);
  const reconciles = r.openExceptions.length === 0 && r.unconfirmedChecks.length === 0;
  const total = r.collectedCents + r.clearingCents + r.stillDueCents;
  const pct = (c: number) => (total > 0 ? `${((c / total) * 100).toFixed(1)}%` : "0%");
  const owedTotal = r.behind.reduce((s, h) => s + h.owesCents, 0);

  return (
    <Page access={access} current="reports">
      <div className="dv-report">
        <div className="dv-report__meta">
          <div>
            <h1 className="dv-h1">{r.label} report</h1>
            <p className="dv-muted" style={{ margin: "4px 0 0" }}>{access.hoaName}, {r.homes} homes. As of {formatDate(today, true)}.</p>
          </div>
          <div className="dv-actions dv-noprint">
            <Link className="dv-btn" href={`?month=${shiftMonth(month, -1)}`}>Previous month</Link>
            <a className="dv-btn" href={`/api/hoas/${hoaId}/export.csv`}>Export ledger (CSV)</a>
          </div>
        </div>

        {reconciles ? (
          <Notice tone="done" title="The books reconcile">Every payment is in the ledger and every check deposit is confirmed.</Notice>
        ) : (
          <Notice tone={r.openExceptions.length ? "problem" : undefined} title={r.openExceptions.length ? `${r.openExceptions.length} ${r.openExceptions.length === 1 ? "problem needs" : "problems need"} attention` : "The books reconcile, with one thing to confirm"}>
            <ul>
              {r.openExceptions.map((e) => <li key={e.id}>{e.summary}</li>)}
              {r.unconfirmedChecks.length > 0 && <li>{r.unconfirmedChecks.length} check {r.unconfirmedChecks.length === 1 ? "deposit" : "deposits"} to confirm ({formatCents(r.unconfirmedChecks.reduce((s, c) => s + c.amountCents, 0))})</li>}
            </ul>
          </Notice>
        )}

        <section className="dv-section" aria-labelledby="r-dues">
          <div className="dv-section__head"><h2 className="dv-h2" id="r-dues">Dues</h2>
            <span className="dv-muted dv-small">{formatCents(r.chargedCents)} charged in {r.label}</span></div>
          {total > 0 && (
            <div className="dv-bar" role="img" aria-label={`${formatCents(r.collectedCents)} collected, ${formatCents(r.clearingCents)} clearing, ${formatCents(r.stillDueCents)} still due`}>
              <div className="dv-bar__seg dv-bar__seg--paid" style={{ width: pct(r.collectedCents) }} />
              <div className="dv-bar__seg dv-bar__seg--clearing" style={{ width: pct(r.clearingCents) }} />
              <div className="dv-bar__seg dv-bar__seg--due" style={{ flex: 1 }} />
            </div>
          )}
          <ul className="dv-legend">
            <li><Mark kind="paid">Collected</Mark><span className="dv-legend__amount">{formatCents(r.collectedCents)}</span><span className="dv-legend__count">{r.collectedHomes} homes</span></li>
            <li><Mark kind="clearing">Clearing</Mark><span className="dv-legend__amount">{formatCents(r.clearingCents)}</span><span className="dv-legend__count">{r.clearingHomes} homes</span></li>
            <li><Mark kind="due">Still due</Mark><span className="dv-legend__amount">{formatCents(r.stillDueCents)}</span><span className="dv-legend__count">{r.behind.length} homes</span></li>
          </ul>
        </section>

        <section className="dv-section" aria-labelledby="r-late">
          <div className="dv-section__head"><h2 className="dv-h2" id="r-late">Homes behind</h2>
            {r.behind.length > 0 && <span className="dv-muted dv-small">{formatCents(owedTotal)} owed in total</span>}</div>
          {r.behind.length === 0 ? <p className="dv-muted">No home owes anything.</p> : (
            <table className="dv-table dv-table--responsive">
              <thead><tr><th>Lot</th><th>Owner</th><th className="dv-r">Owes</th><th>Unpaid since</th><th>Status</th></tr></thead>
              <tbody>{r.behind.map((h) => (
                <tr key={h.unitId}>
                  <td>{h.lot}</td><td>{h.owner}</td><td className="dv-r">{formatCents(h.owesCents)}</td>
                  <td>{formatDate(h.since, true)} ({h.daysLate} {h.daysLate === 1 ? "day" : "days"})</td>
                  <td><Mark kind={h.overdue ? "overdue" : "due"}>{h.overdue ? "Overdue" : "Due"}</Mark>
                    {h.lateFeeCents > 0 && <><br /><span className="dv-muted dv-small">Includes {formatCents(h.lateFeeCents)} in late fees</span></>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <p className="dv-small dv-muted" style={{ margin: "12px 0 0" }}>Late fees are charged only as the board&apos;s written policy says. Dwellvia sends reminders only; any further collection step is the board&apos;s decision.</p>
        </section>

        <section className="dv-section" aria-labelledby="r-ret">
          <h2 className="dv-h2" id="r-ret" style={{ marginBottom: 16 }}>Returned payments</h2>
          {r.returned.length === 0 ? <p className="dv-muted">None in {r.label}.</p> : (
            <ul className="dv-statement">{r.returned.map((p) => (
              <li key={p.id}><span className="dv-statement__date">{formatDate(p.date)}</span>
                <span>Lot {p.lot}{p.reason ? `: ${p.reason}` : ""}</span>
                <span className="dv-statement__amt">{formatCents(p.amountCents)}</span>
                <Mark kind={p.repaid ? "paid" : "returned"}>{p.repaid ? "Paid again" : "Returned"}</Mark></li>
            ))}</ul>
          )}
        </section>

        <section className="dv-section" aria-labelledby="r-rec">
          <h2 className="dv-h2" id="r-rec" style={{ marginBottom: 16 }}>Where the money went</h2>
          <div className="dv-pair">
            <dl className="dv-dl">
              <div><dt>Paid online, {r.online.count} {r.online.count === 1 ? "payment" : "payments"}</dt><dd>{formatCents(r.online.cents)}</dd></div>
              <div className="is-total"><dt>Paid out by Stripe to the HOA&apos;s bank, before Stripe&apos;s fees</dt><dd>{formatCents(r.online.cents)}</dd></div>
            </dl>
            <dl className="dv-dl">
              <div><dt>Checks, {r.checks.count} {r.checks.count === 1 ? "payment" : "payments"}</dt><dd>{formatCents(r.checks.cents)}</dd></div>
              <div><dt>Deposit confirmed by treasurer</dt><dd>{formatCents(r.checks.confirmedCents)}</dd></div>
              <div className="is-total"><dt>Waiting for confirmation</dt><dd>{formatCents(r.checks.cents - r.checks.confirmedCents)}</dd></div>
            </dl>
          </div>
          <p className="dv-small dv-muted" style={{ margin: "12px 0 0" }}>The money stays in the HOA&apos;s own Stripe and bank accounts; Dwellvia never holds it.</p>

          {canEdit && r.unconfirmedChecks.length > 0 && (
            <div className="dv-noprint" style={{ marginTop: 24, maxWidth: 560 }}>
              <h3 className="dv-h3" style={{ marginBottom: 12 }}>Confirm check deposits</h3>
              <ActionForm action={confirmDeposits.bind(null, hoaId)} submitLabel="Confirm ticked deposits" pendingLabel="Confirming…">
                <fieldset className="dv-choices"><legend className="dv-visually-hidden">Checks waiting for confirmation</legend>
                  {r.unconfirmedChecks.map((c) => (
                    <label key={c.id} className="dv-choice"><input type="checkbox" name="paymentId" value={c.id} />
                      <span><span className="dv-choice__title">Lot {c.lot}: {formatCents(c.amountCents)}</span>
                        <span className="dv-choice__hint">{c.checkNumber ? `Check #${c.checkNumber}, ` : ""}received {formatDate(c.received, true)}</span></span></label>
                  ))}
                </fieldset>
              </ActionForm>
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
