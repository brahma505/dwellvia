import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AccessError, requireHoa, type HoaAccess, type ViewerRole } from "@/modules/access";

/** Page guard: signed-out → /login (inside requireHoa); no role for this HOA → 404. */
export async function guard(hoaId: string, roles: ViewerRole[]): Promise<HoaAccess> {
  try {
    return await requireHoa(hoaId, roles);
  } catch (err) {
    if (err instanceof AccessError) notFound();
    throw err;
  }
}

export const TREASURER: ViewerRole[] = ["treasurer", "operator"];
export const BOARD: ViewerRole[] = ["treasurer", "board_viewer", "operator"];

type NavItem = { key: string; label: string; href: string };

function navFor(a: HoaAccess): NavItem[] {
  const base = `/hoa/${a.hoaId}`;
  const items: NavItem[] = [
    { key: "overview", label: "Overview", href: base },
    { key: "homes", label: "Homes", href: `${base}/homes` },
    { key: "reports", label: "Reports", href: `${base}/report` },
  ];
  if (a.role !== "board_viewer") {
    items.push({ key: "members", label: "Members", href: `${base}/members` });
    items.push({ key: "settings", label: "Settings", href: `${base}/settings` });
  }
  return items;
}

export function AppHeader({ access, current }: { access: HoaAccess; current: string }) {
  const nav = navFor(access);
  const links = nav.map((n) => (
    <Link key={n.key} href={n.href} aria-current={n.key === current ? "page" : undefined}>{n.label}</Link>
  ));
  return (
    <header className="dv-header dv-noprint">
      <Link className="dv-wordmark" href="/home" aria-label="Dwellvia home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dv-logo-full" src="/dwellvia-logo.svg" alt="Dwellvia" height={32} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dv-logo-mark" src="/dwellvia-mark.svg" alt="Dwellvia" height={32} />
      </Link>
      <span className="dv-header__hoa">{access.hoaName}</span>
      <nav className="dv-nav" aria-label="Main">
        {links}
        <form action="/auth/signout" method="post" className="dv-inline-form">
          <button className="dv-btn dv-btn--quiet dv-btn--compact" type="submit">Sign out</button>
        </form>
      </nav>
      <details className="dv-menu">
        <summary className="dv-btn dv-btn--compact">Menu</summary>
        <nav aria-label="Main" className="dv-stack" style={{ position: "absolute", right: 16, top: 56, background: "var(--surface)", border: "1.5px solid var(--line)", borderRadius: 6, padding: 16, zIndex: 10, minWidth: 200 }}>
          {links}
          <form action="/auth/signout" method="post"><button className="dv-btn dv-btn--compact" type="submit">Sign out</button></form>
        </nav>
      </details>
    </header>
  );
}

export function Page({ access, current, children, narrow }: { access: HoaAccess; current: string; children: ReactNode; narrow?: boolean }) {
  return (
    <>
      <AppHeader access={access} current={current} />
      <main className="dv-page" style={narrow ? { maxWidth: 880 } : undefined}>{children}</main>
    </>
  );
}

export type MarkKind = "paid" | "clearing" | "due" | "overdue" | "returned" | "credit";

export function Mark({ kind, children }: { kind: MarkKind; children: ReactNode }) {
  return <span className={`dv-mark dv-mark--${kind}`}>{children}</span>;
}

export function Notice({ tone, title, children }: { tone?: "done" | "problem" | "clearing"; title: string; children?: ReactNode }) {
  return (
    <div className={`dv-notice${tone ? ` dv-notice--${tone}` : ""}`} role={tone === "problem" ? "alert" : undefined}>
      <div className="dv-notice__body">
        <p className="dv-notice__title">{title}</p>
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  );
}

export function formatDate(iso: string, withYear = false): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}
