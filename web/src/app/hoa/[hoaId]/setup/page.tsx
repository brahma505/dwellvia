import type { Metadata } from "next";
import { formatCents } from "@/lib/money";
import { getImport, setupStatus, todayIn } from "@/modules/onboarding";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/app/_ui/ActionForm";
import { guard, Notice, Page, TREASURER } from "@/app/_ui/shell";
import { approveBalances, importRoster, saveDues, uploadRoster } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Set up" };

export default async function SetupPage({ params, searchParams }: PageProps<"/hoa/[hoaId]/setup">) {
  const { hoaId } = await params;
  const { import: importParam } = await searchParams;
  const access = await guard(hoaId, TREASURER);
  const status = await setupStatus(hoaId);
  const { data: hoa } = await createAdminClient().from("hoas").select("timezone").eq("id", hoaId).single();
  const today = todayIn(hoa?.timezone ?? "America/New_York");
  const importId = typeof importParam === "string" ? importParam : status.committedImportId;
  const imp = importId ? await getImport(hoaId, importId).catch(() => null) : null;
  const step = status.homes === 0 ? 1 : !status.balancesApprovedAt ? 2 : 3;

  return (
    <Page access={access} current="settings" narrow>
      <ol className="dv-steps">
        <li className={step > 1 ? "is-done" : undefined} aria-current={step === 1 ? "step" : undefined}>Import roster</li>
        <li className={step > 2 ? "is-done" : undefined} aria-current={step === 2 ? "step" : undefined}>Approve balances</li>
        <li aria-current={step === 3 ? "step" : undefined}>Dues schedule</li>
      </ol>

      {step === 1 && (
        <section className="dv-section">
          <h1 className="dv-h1">Import the owner roster</h1>
          <p className="dv-muted">A CSV with a header row naming the columns <strong>lot</strong>, <strong>owner</strong>, <strong>email</strong> and <strong>balance</strong> (what each home owes today; a credit is negative). An <strong>address</strong> column is optional.</p>
          {!imp || imp.committed_at ? (
            <ActionForm action={uploadRoster.bind(null, hoaId)} submitLabel="Check the file" pendingLabel="Checking…">
              <div className="dv-field">
                <label className="dv-label" htmlFor="roster">Roster file</label>
                <input className="dv-input" id="roster" name="roster" type="file" accept=".csv,text/csv" required />
              </div>
            </ActionForm>
          ) : (
            <>
              {imp.parsed.problems.length > 0 ? (
                <Notice tone="problem" title={`${imp.parsed.problems.length} ${imp.parsed.problems.length === 1 ? "row needs" : "rows need"} fixing`}>
                  <ul>{imp.parsed.problems.map((p) => <li key={p.line}>Line {p.line}: {p.message}</li>)}</ul>
                  <p>Fix them in your spreadsheet and upload the file again. Nothing has been imported.</p>
                </Notice>
              ) : (
                <Notice tone="done" title={`${imp.parsed.rows.length} homes ready to import`}>
                  <p>Total owed today: {formatCents(imp.parsed.rows.reduce((s, r) => s + r.balanceCents, 0))}. Check the list, then import.</p>
                </Notice>
              )}
              <table className="dv-table" style={{ marginTop: 16 }}>
                <thead><tr><th>Lot</th><th>Owner</th><th>Email</th><th className="dv-r">Balance</th></tr></thead>
                <tbody>{imp.parsed.rows.map((r) => (
                  <tr key={r.line}><td>{r.lot}</td><td>{r.ownerName}</td><td>{r.email}</td><td className="dv-r">{formatCents(r.balanceCents)}</td></tr>
                ))}</tbody>
              </table>
              <div className="dv-actions" style={{ marginTop: 24 }}>
                {imp.parsed.problems.length === 0 && (
                  <ActionForm action={importRoster.bind(null, hoaId, imp.id)} submitLabel={`Import ${imp.parsed.rows.length} homes`} pendingLabel="Importing…" className="" />
                )}
                <a className="dv-btn" href={`/hoa/${hoaId}/setup`}>Upload a different file</a>
              </div>
            </>
          )}
        </section>
      )}

      {step === 2 && imp && (
        <section className="dv-section">
          <h1 className="dv-h1">Approve the opening balances</h1>
          <p className="dv-muted">These become each home&apos;s starting balance. Once approved they can only be corrected with a new entry, never edited.</p>
          <table className="dv-table" style={{ margin: "16px 0" }}>
            <thead><tr><th>Lot</th><th>Owner</th><th className="dv-r">Opening balance</th></tr></thead>
            <tbody>{imp.parsed.rows.map((r) => (
              <tr key={r.line}><td>{r.lot}</td><td>{r.ownerName}</td><td className="dv-r">{formatCents(r.balanceCents)}</td></tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={2}><strong>Total</strong></td><td className="dv-r"><strong>{formatCents(imp.parsed.rows.reduce((s, r) => s + r.balanceCents, 0))}</strong></td></tr></tfoot>
          </table>
          {access.role === "treasurer" ? (
            <ActionForm action={approveBalances.bind(null, hoaId, imp.id)} submitLabel="Approve opening balances" pendingLabel="Approving…">
              <div className="dv-field"><label className="dv-label" htmlFor="asOf">Correct as of</label>
                <input className="dv-input" id="asOf" name="asOf" type="date" defaultValue={today} required style={{ maxWidth: 220 }} /></div>
              <label className="dv-choice"><input type="checkbox" name="confirm" /><span><span className="dv-choice__title">These match my records</span>
                <span className="dv-choice__hint">The approval is recorded with your name and the file&apos;s fingerprint.</span></span></label>
            </ActionForm>
          ) : (
            <Notice title="Waiting for the treasurer">Only the HOA&apos;s treasurer can approve opening balances.</Notice>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="dv-section">
          <h1 className="dv-h1">Dues schedule</h1>
          {status.schedule && <p className="dv-muted">Now: {formatCents(status.schedule.amount_cents)} {status.schedule.frequency}, first due {status.schedule.first_due_date}.</p>}
          <ActionForm action={saveDues.bind(null, hoaId)} submitLabel="Save dues schedule" pendingLabel="Saving…">
            <div className="dv-field"><label className="dv-label" htmlFor="amount">Dues per home</label>
              <div className="dv-money-input" style={{ maxWidth: 200 }}><span>$</span>
                <input className="dv-input" id="amount" name="amount" inputMode="decimal" required defaultValue={status.schedule ? (status.schedule.amount_cents / 100).toFixed(2) : ""} /></div></div>
            <fieldset className="dv-choices"><legend className="dv-label">How often</legend>
              {(["monthly", "quarterly", "annual"] as const).map((f) => (
                <label key={f} className="dv-choice"><input type="radio" name="frequency" value={f} defaultChecked={(status.schedule?.frequency ?? "quarterly") === f} />
                  <span><span className="dv-choice__title">{f[0].toUpperCase() + f.slice(1)}</span></span></label>
              ))}
            </fieldset>
            <div className="dv-field"><label className="dv-label" htmlFor="firstDueDate">First due date</label>
              <input className="dv-input" id="firstDueDate" name="firstDueDate" type="date" required defaultValue={status.schedule?.first_due_date ?? ""} style={{ maxWidth: 220 }} />
              <p className="dv-hint">Later dates follow from this one. Dues before the opening-balance date are already in the opening balances.</p></div>
          </ActionForm>
        </section>
      )}
    </Page>
  );
}
