import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOperator, listMyHoas, requireViewer } from "@/modules/access";
import { ActionForm } from "@/app/_ui/ActionForm";
import { createHoa } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Your HOAs" };

export default async function HomePage() {
  const viewer = await requireViewer();
  const operator = await isOperator(viewer.userId);
  const { memberships, invitations } = await listMyHoas(viewer.userId);

  // One HOA and nothing else to choose: go straight there.
  if (!operator && memberships.length === 1 && invitations.length === 0) redirect(`/hoa/${memberships[0].hoa_id}`);

  const allHoas = operator
    ? (await createAdminClient().from("hoas").select("id, name, state").order("name")).data ?? []
    : [];

  return (
    <main className="dv-page" style={{ maxWidth: 880 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/dwellvia-logo.svg" alt="Dwellvia" height={32} />
      <h1 className="dv-h1" style={{ marginTop: 24 }}>{operator ? "All HOAs" : "Your HOAs"}</h1>
      <p className="dv-muted">Signed in as {viewer.email}.</p>

      {invitations.length > 0 && (
        <section className="dv-section">
          <h2 className="dv-h2">Invitations</h2>
          <ul className="dv-statement">
            {invitations.map((i) => (
              <li key={i.id}>
                <span className="dv-statement__date">{i.role === "treasurer" ? "Treasurer" : "Board"}</span>
                <span>{i.hoas?.name}{i.handover_from_membership_id ? " (treasurer handover)" : ""}</span>
                <span className="dv-statement__amt"><Link className="dv-link" href={`/invites/${i.id}`}>Review</Link></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {memberships.length > 0 && (
        <section className="dv-section">
          <h2 className="dv-h2">Member of</h2>
          <ul className="dv-statement">
            {memberships.map((m) => (
              <li key={m.hoa_id}>
                <span className="dv-statement__date">{m.role === "treasurer" ? "Treasurer" : "Board"}</span>
                <span><Link className="dv-link" href={`/hoa/${m.hoa_id}`}>{m.hoas?.name}</Link></span>
                <span />
              </li>
            ))}
          </ul>
        </section>
      )}

      {operator && (
        <>
          <section className="dv-section">
            <h2 className="dv-h2">Every HOA</h2>
            {allHoas.length === 0 ? <p className="dv-muted">No HOAs yet. Add the first one below.</p> : (
              <ul className="dv-statement">
                {allHoas.map((h) => (
                  <li key={h.id}><span className="dv-statement__date">{h.state}</span>
                    <span><Link className="dv-link" href={`/hoa/${h.id}`}>{h.name}</Link></span><span /></li>
                ))}
              </ul>
            )}
          </section>
          <section className="dv-section">
            <h2 className="dv-h2">Add an HOA</h2>
            <p className="dv-muted">The treasurer gets an email invitation and sets up the roster themselves.</p>
            <ActionForm action={createHoa} submitLabel="Add HOA and invite treasurer" pendingLabel="Adding…">
              <div className="dv-field"><label className="dv-label" htmlFor="name">HOA name</label>
                <input className="dv-input" id="name" name="name" required /></div>
              <div className="dv-field"><label className="dv-label" htmlFor="state">State</label>
                <input className="dv-input" id="state" name="state" maxLength={2} required style={{ maxWidth: 120 }} /></div>
              <div className="dv-field"><label className="dv-label" htmlFor="timezone">Time zone</label>
                <select className="dv-input" id="timezone" name="timezone" defaultValue="America/New_York">
                  {["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"]
                    .map((tz) => <option key={tz} value={tz}>{tz.replace("_", " ")}</option>)}
                </select>
                <p className="dv-hint">Dues are posted on the HOA&apos;s own calendar.</p></div>
              <div className="dv-field"><label className="dv-label" htmlFor="treasurerEmail">Treasurer&apos;s email</label>
                <input className="dv-input" id="treasurerEmail" name="treasurerEmail" type="email" required /></div>
            </ActionForm>
          </section>
        </>
      )}

      {!operator && memberships.length === 0 && invitations.length === 0 && (
        <p className="dv-notice" style={{ marginTop: 24 }}>You aren&apos;t a member of any HOA yet. Your treasurer or Dwellvia can invite you.</p>
      )}

      <form action="/auth/signout" method="post" style={{ marginTop: 32 }}>
        <button className="dv-btn dv-btn--compact" type="submit">Sign out</button>
      </form>
    </main>
  );
}
