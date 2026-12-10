import type { Metadata } from "next";
import { formatCents } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayIn, daysBetween } from "@/modules/onboarding";
import { unpaidSince } from "@/modules/reports";
import { ActionForm } from "@/app/_ui/ActionForm";
import { BOARD, formatDate, guard, Mark, Page, type MarkKind } from "@/app/_ui/shell";
import { recordCheck, sendBalanceLink, sendLinksToAllWhoOwe } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Homes" };

export default async function HomesPage({ params }: PageProps<"/hoa/[hoaId]/homes">) {
  const { hoaId } = await params;
  const access = await guard(hoaId, BOARD);
  const canEdit = access.role !== "board_viewer";
  const admin = createAdminClient();
  const [{ data: hoa }, { data: units }, { data: owners }, { data: balances }, { data: entries }] = await Promise.all([
    admin.from("hoas").select("timezone").eq("id", hoaId).single(),
    admin.from("units").select("id, label").eq("hoa_id", hoaId),
    admin.from("unit_ownerships").select("unit_id, owners(name, email)").eq("hoa_id", hoaId).is("end_date", null),
    admin.from("unit_balances").select("unit_id, balance_cents, pending_cents").eq("hoa_id", hoaId),
    admin.from("ledger_entries").select("unit_id, amount_cents, effective_date, created_at").eq("hoa_id", hoaId),
  ]);
  const today = todayIn(hoa?.timezone ?? "America/New_York");
  const ownerOf = new Map((owners ?? []).map((o) => [o.unit_id, o.owners]));
  const balOf = new Map((balances ?? []).map((b) => [b.unit_id, b]));
  const rows = (units ?? [])
    .map((u) => {
      const b = balOf.get(u.id);
      const balance = b?.balance_cents ?? 0;
      const pending = b?.pending_cents ?? 0;
      const since = unpaidSince((entries ?? []).filter((e) => e.unit_id === u.id)
        .map((e) => ({ amountCents: e.amount_cents, effectiveDate: e.effective_date, createdAt: e.created_at })));
      const daysLate = since ? daysBetween(since, today) : 0;
      const status: { kind: MarkKind; word: string } =
        balance < 0 ? { kind: "credit", word: "Credit" }
        : balance === 0 ? { kind: "paid", word: "Paid" }
        : pending >= balance ? { kind: "clearing", word: "Clearing" }
        : daysLate > 30 ? { kind: "overdue", word: "Overdue" }
        : { kind: "due", word: "Due" };
      return { ...u, owner: ownerOf.get(u.id), balance, pending, since, status };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));

  return (
    <Page access={access} current="homes">
      <div className="dv-section__head">
        <h1 className="dv-h1">Homes</h1>
        {canEdit && rows.length > 0 && <ActionForm action={sendLinksToAllWhoOwe.bind(null, hoaId)} submitLabel="Email balance links to everyone who owes" variant="secondary" pendingLabel="Sending…" className="" />}
      </div>
      {rows.length === 0 ? <p className="dv-muted">No homes yet. The treasurer imports the roster from the overview.</p> : (
        <table className="dv-table dv-table--responsive">
          <thead><tr><th>Lot</th><th>Owner</th><th className="dv-r">Balance</th><th>Status</th>{canEdit && <th><span className="dv-visually-hidden">Actions</span></th>}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.label}</td>
                <td>{r.owner?.name}<br /><span className="dv-muted dv-small">{r.owner?.email}</span></td>
                <td className="dv-r">{formatCents(r.balance)}{r.pending > 0 && <><br /><span className="dv-muted dv-small">{formatCents(r.pending)} clearing</span></>}</td>
                <td><Mark kind={r.status.kind}>{r.status.word}</Mark>{r.since && r.balance > 0 && <><br /><span className="dv-muted dv-small">Unpaid since {formatDate(r.since, true)}</span></>}</td>
                {canEdit && <td><ActionForm action={sendBalanceLink.bind(null, hoaId, r.id)} submitLabel="Email balance link" variant="compact" pendingLabel="Sending…" className="" /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {canEdit && rows.length > 0 && (
        <section className="dv-section" style={{ maxWidth: 560 }}>
          <h2 className="dv-h2">Record a check</h2>
          <p className="dv-muted">The payment posts now. Confirm the bank deposit on the monthly report.</p>
          <ActionForm action={recordCheck.bind(null, hoaId)} submitLabel="Record check" pendingLabel="Recording…">
            <div className="dv-field"><label className="dv-label" htmlFor="unitId">Home</label>
              <select className="dv-input" id="unitId" name="unitId" required defaultValue="">
                <option value="" disabled>Choose a lot</option>
                {rows.map((r) => <option key={r.id} value={r.id}>Lot {r.label}{r.owner ? `, ${r.owner.name}` : ""}</option>)}
              </select></div>
            <div className="dv-field"><label className="dv-label" htmlFor="amount">Amount</label>
              <div className="dv-money-input" style={{ maxWidth: 200 }}><span>$</span><input className="dv-input" id="amount" name="amount" inputMode="decimal" required /></div></div>
            <div className="dv-field"><label className="dv-label" htmlFor="checkNumber">Check number (optional)</label>
              <input className="dv-input" id="checkNumber" name="checkNumber" style={{ maxWidth: 200 }} /></div>
            <div className="dv-field"><label className="dv-label" htmlFor="receivedOn">Received on</label>
              <input className="dv-input" id="receivedOn" name="receivedOn" type="date" defaultValue={today} required style={{ maxWidth: 220 }} /></div>
          </ActionForm>
        </section>
      )}
    </Page>
  );
}
