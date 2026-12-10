import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/modules/access";
import { ActionForm } from "@/app/_ui/ActionForm";
import { requestSignInLink } from "./actions";

// Per-user page: it checks who is signed in (or which owner link) before rendering anything, so there is
// no static shell to show first (Next.js "Allow blocking route", blocking-prerender-runtime).
export const instant = false;

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getViewer()) redirect("/home");
  const { error } = await searchParams;
  return (
    <main className="dv-narrow" style={{ paddingTop: 48 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/dwellvia-logo.svg" alt="Dwellvia" height={40} />
      <h1 className="dv-h1" style={{ marginTop: 32 }}>Sign in</h1>
      <p className="dv-muted" style={{ margin: "8px 0 24px" }}>
        For treasurers and board members. We&apos;ll email you a link; there&apos;s no password.
      </p>
      {error ? (
        <p className="dv-form-error" role="alert" style={{ marginBottom: 16 }}>
          That sign-in link has expired or was already used. Ask for a new one below.
        </p>
      ) : null}
      <ActionForm action={requestSignInLink} submitLabel="Email me a sign-in link" pendingLabel="Sending…">
        <div className="dv-field">
          <label className="dv-label" htmlFor="email">Email</label>
          <input className="dv-input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
      </ActionForm>
      <p className="dv-footnote">Homeowners don&apos;t need an account: use the link in your dues email to see your balance.</p>
    </main>
  );
}
