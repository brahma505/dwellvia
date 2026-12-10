import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { escapeHtml, sendMail } from "@/lib/mail";
import { formatCents } from "@/lib/money";
import * as ledger from "@/modules/ledger";

// F7 / HYGIENE-5: owners see one unit's balance through an expiring link. No account, no name, no address.

export const LINK_DAYS = 30;
export const OWNER_COOKIE = "dv_owner";
export const OWNER_COOKIE_MAX_AGE = 60 * 60; // the cookie outlives a visit, not the link
const MAX_LINKS_PER_DAY = 3;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export type ResolvedLink =
  | { status: "ok"; hoaId: string; unitId: string; tokenId: string }
  | { status: "expired"; hoaId: string; unitId: string }
  | { status: "unknown" };

/** Creates a new link for a unit and returns its URL. The raw token exists only in this URL. */
export async function issue(hoaId: string, unitId: string): Promise<{ url: string; tokenId: string }> {
  const token = randomBytes(32).toString("base64url");
  const { data, error } = await createAdminClient().from("balance_link_tokens").insert({
    hoa_id: hoaId, unit_id: unitId, token_hash: hash(token),
    expires_at: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(),
  }).select("id").single();
  if (error) throw new Error(`could not issue link: ${error.message}`);
  return { url: new URL(`/b/${token}`, env().APP_URL).toString(), tokenId: data.id };
}

export async function resolve(token: string): Promise<ResolvedLink> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { status: "unknown" };
  const admin = createAdminClient();
  const { data } = await admin.from("balance_link_tokens")
    .select("id, hoa_id, unit_id, expires_at, revoked_at").eq("token_hash", hash(token)).maybeSingle();
  if (!data) return { status: "unknown" };
  if (data.revoked_at || new Date(data.expires_at) <= new Date()) {
    return { status: "expired", hoaId: data.hoa_id, unitId: data.unit_id };
  }
  await admin.from("balance_link_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return { status: "ok", hoaId: data.hoa_id, unitId: data.unit_id, tokenId: data.id };
}

export async function revoke(tokenId: string) {
  await createAdminClient().from("balance_link_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", tokenId);
}

async function currentOwner(unitId: string) {
  const { data } = await createAdminClient().from("unit_ownerships")
    .select("owner_id, owners(email)").eq("unit_id", unitId).is("end_date", null).maybeSingle();
  return data ? { ownerId: data.owner_id, email: data.owners?.email ?? null } : null;
}

/** Emails a fresh link to the owner on file. Rate-limited per unit. Returns whether an email went out. */
export async function sendLink(hoaId: string, unitId: string): Promise<boolean> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await admin.from("balance_link_tokens").select("id", { count: "exact", head: true })
    .eq("unit_id", unitId).gte("created_at", since);
  if ((count ?? 0) >= MAX_LINKS_PER_DAY) return false;

  const owner = await currentOwner(unitId);
  if (!owner?.email) return false;
  const [{ data: hoa }, { data: unit }, b] = await Promise.all([
    admin.from("hoas").select("name").eq("id", hoaId).single(),
    admin.from("units").select("label").eq("id", unitId).single(),
    ledger.balance(unitId),
  ]);
  if (!hoa || !unit) return false;
  const { url, tokenId } = await issue(hoaId, unitId);
  const due = ledger.payableCents(b);
  const subject = `${hoa.name}: your balance for Lot ${unit.label}`;
  const line = due > 0 ? `You owe ${formatCents(due)}.` : "You don't owe anything right now.";
  const { messageId } = await sendMail({
    to: owner.email,
    subject,
    text: `${line}\n\nSee your balance and pay: ${url}\n\nThis link works for ${LINK_DAYS} days. Dwellvia collects dues for ${hoa.name} and will never ask for your bank login or card number by email.`,
    html: `<p>${escapeHtml(line)}</p><p><a href="${escapeHtml(url)}">See your balance and pay</a></p><p style="color:#4e5d55">This link works for ${LINK_DAYS} days. Dwellvia collects dues for ${escapeHtml(hoa.name)} and will never ask for your bank login or card number by email.</p>`,
  });
  await admin.from("notices").insert({
    hoa_id: hoaId, unit_id: unitId, owner_id: owner.ownerId, kind: "balance_link", cycle_key: tokenId, step: 0,
    to_email: owner.email, subject, provider_message_id: messageId, status: "sent", sent_at: new Date().toISOString(),
  });
  return true;
}

/** Everything the owner's page shows. Lot number and amounts only: no owner name or address (HYGIENE-5). */
export async function ownerView(unitId: string) {
  const admin = createAdminClient();
  const { data: unit } = await admin.from("units").select("label, hoa_id, hoas(name)").eq("id", unitId).single();
  if (!unit) throw new Error("unit not found");
  const [b, { data: entries }, { data: processing }] = await Promise.all([
    ledger.balance(unitId),
    admin.from("ledger_entries").select("id, kind, amount_cents, effective_date, memo")
      .eq("unit_id", unitId).order("effective_date", { ascending: false }).order("created_at", { ascending: false }).limit(12),
    admin.from("payments").select("id, amount_cents, method, created_at")
      .eq("unit_id", unitId).eq("status", "processing").order("created_at", { ascending: false }),
  ]);
  return {
    hoaId: unit.hoa_id,
    hoaName: unit.hoas?.name ?? "",
    lot: unit.label,
    balanceCents: b.balanceCents,
    pendingCents: b.pendingCents,
    payableCents: ledger.payableCents(b),
    entries: entries ?? [],
    processing: processing ?? [],
  };
}
