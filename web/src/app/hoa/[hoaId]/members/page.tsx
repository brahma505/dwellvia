import type { Metadata } from "next";
import { listMembers } from "@/modules/access";
import { ActionForm } from "@/app/_ui/ActionForm";
import { formatDate, guard, Notice, Page, TREASURER } from "@/app/_ui/shell";
import { cancelInvite, handOver, inviteBoardMember, removeMember } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage({ params }: PageProps<"/hoa/[hoaId]/members">) {
  const { hoaId } = await params;
  const access = await guard(hoaId, TREASURER);
  const { members, invitations, changes } = await listMembers(hoaId);
  const pendingHandover = invitations.find((i) => i.isHandover);

  return (
    <Page access={access} current="members" narrow>
      <h1 className="dv-h1">Members</h1>

      <section className="dv-section">
        <table className="dv-table dv-table--responsive">
          <thead><tr><th>Email</th><th>Role</th><th>Last signed in</th><th><span className="dv-visually-hidden">Actions</span></th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.membershipId}>
                <td>{m.email}{m.userId === access.userId ? " (you)" : ""}</td>
                <td>{m.role === "treasurer" ? "Treasurer" : "Board"}</td>
                <td>{m.lastSignIn ? formatDate(m.lastSignIn, true) : "Never"}</td>
                <td>{m.role !== "treasurer" && <ActionForm action={removeMember.bind(null, hoaId, m.membershipId)} submitLabel="Remove" variant="compact" pendingLabel="Removing…" className="" />}</td>
              </tr>
            ))}
            {invitations.map((i) => (
              <tr key={i.id}>
                <td>{i.email}</td>
                <td>{i.isHandover ? "Treasurer (handover)" : "Board"}, invited</td>
                <td className="dv-muted">Invited {formatDate(i.createdAt, true)}</td>
                <td><ActionForm action={cancelInvite.bind(null, hoaId, i.id)} submitLabel="Cancel invitation" variant="compact" pendingLabel="Cancelling…" className="" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="dv-section" style={{ maxWidth: 560 }}>
        <h2 className="dv-h2">Invite a board member</h2>
        <p className="dv-muted">Board members can read reports and balances. They can&apos;t change anything.</p>
        <ActionForm action={inviteBoardMember.bind(null, hoaId)} submitLabel="Send invitation" pendingLabel="Sending…">
          <div className="dv-field"><label className="dv-label" htmlFor="invite-email">Email</label>
            <input className="dv-input" id="invite-email" name="email" type="email" required /></div>
        </ActionForm>
      </section>

      {access.role === "treasurer" && (
        <section className="dv-section" style={{ maxWidth: 560 }} aria-labelledby="handover">
          <h2 className="dv-h2" id="handover">Hand over the treasurer role</h2>
          {pendingHandover ? (
            <Notice tone="clearing" title={`Waiting for ${pendingHandover.email} to accept`}>
              You stay treasurer until they accept. Cancel the invitation above to stop the handover.
            </Notice>
          ) : (
            <>
              <p className="dv-muted">The new treasurer gets the whole history. Nothing changes until they accept.</p>
              <ActionForm action={handOver.bind(null, hoaId)} submitLabel="Send handover" variant="secondary" pendingLabel="Sending…">
                <div className="dv-field"><label className="dv-label" htmlFor="handover-email">New treasurer&apos;s email</label>
                  <input className="dv-input" id="handover-email" name="email" type="email" required /></div>
                <fieldset className="dv-choices"><legend className="dv-label">After the handover, you</legend>
                  <label className="dv-choice"><input type="radio" name="after" value="stay_board_viewer" defaultChecked />
                    <span><span className="dv-choice__title">Stay on as a board member</span><span className="dv-choice__hint">You can still read reports.</span></span></label>
                  <label className="dv-choice"><input type="radio" name="after" value="leave" />
                    <span><span className="dv-choice__title">Leave</span><span className="dv-choice__hint">Your access ends when they accept.</span></span></label>
                </fieldset>
                <label className="dv-choice"><input type="checkbox" name="confirm" />
                  <span><span className="dv-choice__title">I&apos;m handing over the treasurer role</span>
                    <span className="dv-choice__hint">Also outside Dwellvia: add them to the HOA&apos;s Stripe account and tell the bank.</span></span></label>
              </ActionForm>
            </>
          )}
        </section>
      )}

      {changes.length > 0 && (
        <section className="dv-section">
          <h2 className="dv-h2" style={{ marginBottom: 12 }}>Recent access changes</h2>
          <ul className="dv-statement">
            {changes.map((c, i) => (
              <li key={i}><span className="dv-statement__date">{formatDate(c.at)}</span><span>{c.text}</span><span /></li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
