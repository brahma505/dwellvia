import type { Metadata } from "next";
import Link from "next/link";
import { formatCents } from "@/lib/money";
import { activeLateFeePolicy, setupStatus } from "@/modules/onboarding";
import { gatewayMode, refreshAccountStatus } from "@/modules/payments";
import { ActionForm } from "@/app/_ui/ActionForm";
import { formatDate, guard, Notice, Page, TREASURER } from "@/app/_ui/shell";
import { connectStripe, lateFeesOff, saveLateFeePolicy } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: PageProps<"/hoa/[hoaId]/settings">) {
  const { hoaId } = await params;
  const access = await guard(hoaId, TREASURER);
  const [policy, status, mode] = await Promise.all([activeLateFeePolicy(hoaId), setupStatus(hoaId), Promise.resolve(gatewayMode())]);
  const stripe = mode === "stripe" ? await refreshAccountStatus(hoaId) : null;

  return (
    <Page access={access} current="settings" narrow>
      <h1 className="dv-h1">Settings</h1>

      <section className="dv-section" aria-labelledby="s-dues">
        <h2 className="dv-h2" id="s-dues">Dues</h2>
        {status.schedule
          ? <p>{formatCents(status.schedule.amount_cents)} per home, {status.schedule.frequency}, first due {formatDate(status.schedule.first_due_date, true)}. <Link className="dv-link" href={`/hoa/${hoaId}/setup`}>Change</Link></p>
          : <p>Not set yet. <Link className="dv-link" href={`/hoa/${hoaId}/setup`}>Finish setup</Link></p>}
      </section>

      <section className="dv-section" aria-labelledby="s-pay">
        <h2 className="dv-h2" id="s-pay">Online payments</h2>
        {mode === "test" ? (
          <Notice tone="clearing" title="Test mode: no real money moves">
            No Stripe key is set, so owners pay through Dwellvia&apos;s built-in test checkout. Add a Stripe <strong>test</strong> key to use Stripe&apos;s test mode instead.
          </Notice>
        ) : stripe?.chargesEnabled ? (
          <Notice tone="done" title="Stripe is connected">Owners can pay by card or bank transfer. Money goes straight to the HOA&apos;s Stripe account.</Notice>
        ) : (
          <>
            <p className="dv-muted">Owners pay into the HOA&apos;s own Stripe account; Dwellvia never holds the money. Stripe asks for the HOA&apos;s details and bank account.</p>
            {access.role === "treasurer"
              ? <ActionForm action={connectStripe.bind(null, hoaId)} submitLabel={stripe?.connected ? "Finish Stripe setup" : "Connect Stripe"} pendingLabel="Opening Stripe…" />
              : <p>Only the treasurer can connect Stripe.</p>}
          </>
        )}
      </section>

      <section className="dv-section" aria-labelledby="s-late">
        <h2 className="dv-h2" id="s-late">Late fees</h2>
        {policy ? (
          <Notice title="Late fees are on">
            <p>{policy.fee_type === "flat" ? formatCents(policy.fee_cents ?? 0) : `${(policy.fee_bps ?? 0) / 100}% of the overdue amount`}
              {policy.max_fee_cents ? `, at most ${formatCents(policy.max_fee_cents)}` : ""}, once per dues period, {policy.grace_days} days after the due date
              {policy.only_after_notice_delivered ? ", and only after the owner's notice was delivered" : ""}.</p>
            <p className="dv-small">From &ldquo;{policy.source_document_name}&rdquo;, adopted {formatDate(policy.adopted_on, true)}.</p>
          </Notice>
        ) : (
          <p className="dv-muted">Off. Dwellvia adds late fees only when you enter the board&apos;s written policy here, exactly as written.</p>
        )}

        <details style={{ marginTop: 16 }} open={!policy}>
          <summary className="dv-link">{policy ? "Replace the policy" : "Enter the board's late-fee policy"}</summary>
          <div style={{ marginTop: 16 }}>
            <ActionForm action={saveLateFeePolicy.bind(null, hoaId)} submitLabel="Save late-fee policy" pendingLabel="Saving…">
              <div className="dv-field"><label className="dv-label" htmlFor="sourceDocumentName">Written policy it comes from</label>
                <input className="dv-input" id="sourceDocumentName" name="sourceDocumentName" placeholder="Collection policy, section 4" required /></div>
              <div className="dv-field"><label className="dv-label" htmlFor="adoptedOn">Date the board adopted it</label>
                <input className="dv-input" id="adoptedOn" name="adoptedOn" type="date" required style={{ maxWidth: 220 }} /></div>
              <fieldset className="dv-choices"><legend className="dv-label">Fee</legend>
                <label className="dv-choice"><input type="radio" name="feeType" value="flat" defaultChecked />
                  <span><span className="dv-choice__title">A fixed amount</span>
                    <span className="dv-money-input" style={{ maxWidth: 160, marginTop: 8 }}><span>$</span><input className="dv-input" name="feeAmount" inputMode="decimal" aria-label="Fixed fee amount" /></span></span></label>
                <label className="dv-choice"><input type="radio" name="feeType" value="percent" />
                  <span><span className="dv-choice__title">A percentage of the overdue amount</span>
                    <input className="dv-input" name="feePercent" inputMode="decimal" aria-label="Percentage" placeholder="10" style={{ maxWidth: 120, marginTop: 8 }} /></span></label>
              </fieldset>
              <div className="dv-field"><label className="dv-label" htmlFor="maxFee">Maximum fee (optional)</label>
                <div className="dv-money-input" style={{ maxWidth: 160 }}><span>$</span><input className="dv-input" id="maxFee" name="maxFee" inputMode="decimal" /></div></div>
              <div className="dv-field"><label className="dv-label" htmlFor="graceDays">Days after the due date before a fee</label>
                <input className="dv-input" id="graceDays" name="graceDays" type="number" min={0} max={365} defaultValue={15} required style={{ maxWidth: 120 }} /></div>
              <label className="dv-choice"><input type="checkbox" name="afterNotice" defaultChecked />
                <span><span className="dv-choice__title">Only after the owner&apos;s dues notice was delivered</span></span></label>
              <div className="dv-field"><label className="dv-label" htmlFor="noticeWording">Late-notice wording, from the policy</label>
                <textarea className="dv-input" id="noticeWording" name="noticeWording" rows={3} required /></div>
            </ActionForm>
            {policy && <div style={{ marginTop: 16 }}><ActionForm action={lateFeesOff.bind(null, hoaId)} submitLabel="Turn late fees off" variant="danger" pendingLabel="Turning off…" /></div>}
          </div>
        </details>
      </section>
    </Page>
  );
}
