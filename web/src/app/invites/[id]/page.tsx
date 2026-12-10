import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/modules/access";
import { ActionForm } from "@/app/_ui/ActionForm";
import { accept } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Invitation" };

export default async function InvitePage({ params }: PageProps<"/invites/[id]">) {
  const { id } = await params;
  await requireViewer();
  // Read through RLS: people can only see their own invitations.
  const supabase = await createClient();
  const { data: inv } = await supabase.from("invitations")
    .select("id, role, accepted_at, cancelled_at, handover_from_membership_id, outgoing_after, hoas(name)")
    .eq("id", id).maybeSingle();
  if (!inv) notFound();
  const hoa = inv.hoas?.name ?? "the HOA";

  if (inv.accepted_at || inv.cancelled_at) {
    return (
      <main className="dv-narrow" style={{ paddingTop: 48 }}>
        <h1 className="dv-h1">This invitation is closed</h1>
        <p>{inv.accepted_at ? "It has already been accepted." : "It was cancelled."} Go to <a className="dv-link" href="/home">your HOAs</a>.</p>
      </main>
    );
  }

  const handover = !!inv.handover_from_membership_id;
  return (
    <main className="dv-narrow" style={{ paddingTop: 48 }}>
      <h1 className="dv-h1">{handover ? `Take over as treasurer of ${hoa}` : `Join ${hoa} on Dwellvia`}</h1>
      {handover ? (
        <>
          <p>When you accept, you become treasurer and the current treasurer&apos;s access as treasurer ends
            {inv.outgoing_after === "stay_board_viewer" ? " (they stay on as a board member)" : ""}. The full history stays with the HOA.</p>
          <p className="dv-muted">Still to do outside Dwellvia: the board adds you to the HOA&apos;s Stripe account and tells the bank about the new treasurer.</p>
        </>
      ) : (
        <p>As a board member you can read the monthly reports and the ledger.</p>
      )}
      <ActionForm action={accept.bind(null, inv.id)} submitLabel={handover ? "Accept and become treasurer" : "Accept invitation"} pendingLabel="Accepting…" />
    </main>
  );
}
