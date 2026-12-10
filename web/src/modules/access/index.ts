import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { escapeHtml, sendMail } from "@/lib/mail";
import type { Database } from "@/lib/database.types";

// F9: sign-in checks, invitations, revocation and treasurer handover (ARCHITECTURE.md §5, J6).

export type MemberRole = Database["public"]["Enums"]["member_role"];
export type ViewerRole = MemberRole | "operator";
export type Viewer = { userId: string; email: string };
export type HoaAccess = Viewer & { hoaId: string; hoaName: string; role: ViewerRole };

export class AccessError extends Error {}

/** The signed-in user, verified from the session's JWT, or null. */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { userId: claims.sub, email: String(claims.email ?? "") };
}

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

async function roleFor(userId: string, hoaId: string): Promise<ViewerRole | null> {
  const admin = createAdminClient();
  const [{ data: op }, { data: m }] = await Promise.all([
    admin.from("operators").select("user_id").eq("user_id", userId).maybeSingle(),
    admin.from("memberships").select("role").eq("hoa_id", hoaId).eq("user_id", userId).is("revoked_at", null).maybeSingle(),
  ]);
  if (m) return m.role;
  return op ? "operator" : null;
}

/**
 * Every HOA page and action starts here. Signed-out people go to /login; people without the
 * right role for this HOA get "not found", so the page doesn't reveal that the HOA exists.
 */
export async function requireHoa(hoaId: string, allowed: ViewerRole[]): Promise<HoaAccess> {
  const viewer = await requireViewer();
  if (!/^[0-9a-f-]{36}$/i.test(hoaId)) throw new AccessError("not found");
  const role = await roleFor(viewer.userId, hoaId);
  if (!role || !allowed.includes(role)) throw new AccessError("not found");
  const { data: hoa } = await createAdminClient().from("hoas").select("name").eq("id", hoaId).single();
  if (!hoa) throw new AccessError("not found");
  return { ...viewer, hoaId, hoaName: hoa.name, role };
}

/** HOAs the signed-in user belongs to (read through RLS) and their open invitations. */
export async function listMyHoas(userId: string) {
  const supabase = await createClient();
  const [{ data: memberships }, { data: invitations }] = await Promise.all([
    supabase.from("memberships").select("hoa_id, role, hoas(name)").eq("user_id", userId).is("revoked_at", null),
    supabase.from("invitations").select("id, role, hoa_id, handover_from_membership_id, hoas(name)")
      .eq("user_id", userId).is("accepted_at", null).is("cancelled_at", null),
  ]);
  return { memberships: memberships ?? [], invitations: invitations ?? [] };
}

export async function isOperator(userId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("operators").select("user_id").eq("user_id", userId).maybeSingle();
  return Boolean(data);
}

async function findOrCreateUser(email: string): Promise<string> {
  const admin = createAdminClient();
  const normalized = email.trim().toLowerCase();
  // Sign-up is off; the server creates invited users (magic links use shouldCreateUser: false).
  const created = await admin.auth.admin.createUser({ email: normalized, email_confirm: true });
  if (created.data.user) return created.data.user.id;
  // Already exists: find them. Fine at HOA scale (a few hundred users per page).
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new AccessError(error.message);
    const hit = data.users.find((u) => u.email?.toLowerCase() === normalized);
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  throw new AccessError(created.error?.message ?? "could not create user");
}

/** A one-time sign-in link that lands on the invitation page. */
async function signInLink(email: string, next: string): Promise<string> {
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) throw new AccessError(error?.message ?? "could not create link");
  const url = new URL("/auth/confirm", env().APP_URL);
  url.searchParams.set("token_hash", data.properties.hashed_token);
  url.searchParams.set("type", "magiclink");
  url.searchParams.set("next", next);
  return url.toString();
}

type Json = Database["public"]["Tables"]["audit_log"]["Insert"]["details"];

async function audit(actor: string, hoaId: string, action: string, entityId: string, details: Json) {
  await createAdminClient().from("audit_log").insert({
    actor_user_id: actor, hoa_id: hoaId, action, entity: "invitations", entity_id: entityId, details,
  });
}

export async function invite(args: {
  hoaId: string; hoaName: string; email: string; role: MemberRole; actor: Viewer;
  handover?: { fromMembershipId: string; outgoingAfter: Database["public"]["Enums"]["after_handover"] };
}): Promise<string> {
  const admin = createAdminClient();
  const email = args.email.trim().toLowerCase();
  const userId = await findOrCreateUser(email);
  if (userId === args.actor.userId) throw new AccessError("You can't invite yourself.");
  const { data: inv, error } = await admin.from("invitations").insert({
    hoa_id: args.hoaId, email, user_id: userId, role: args.role, invited_by: args.actor.userId,
    handover_from_membership_id: args.handover?.fromMembershipId ?? null,
    outgoing_after: args.handover?.outgoingAfter ?? null,
  }).select("id").single();
  if (error) {
    if (error.code === "23505") throw new AccessError("This person already has an open invitation.");
    throw new AccessError(error.message);
  }
  const link = await signInLink(email, `/invites/${inv.id}`);
  const what = args.handover
    ? `to take over as treasurer of ${args.hoaName}`
    : `to join ${args.hoaName} on Dwellvia as a board member`;
  const appUrl = env().APP_URL;
  await sendMail({
    to: email,
    subject: args.handover ? `${args.hoaName}: you've been asked to take over as treasurer` : `${args.hoaName}: you're invited to Dwellvia`,
    text: `${args.actor.email} has invited you ${what}.\n\nOpen this link to see the details and accept:\n${link}\n\nThe link works once and expires in one hour. You can always ask for a new sign-in link at ${appUrl}/login.`,
    html: `<p>${escapeHtml(args.actor.email)} has invited you ${escapeHtml(what)}.</p><p><a href="${escapeHtml(link)}">See the details and accept</a></p><p>The link works once and expires in one hour. You can always ask for a new sign-in link at ${escapeHtml(appUrl)}/login.</p>`,
  });
  await audit(args.actor.userId, args.hoaId, args.handover ? "access.start_handover" : "access.invite", inv.id,
    { email, role: args.role });
  return inv.id;
}

export async function startHandover(args: {
  hoaId: string; hoaName: string; toEmail: string;
  outgoingAfter: Database["public"]["Enums"]["after_handover"]; actor: Viewer;
}): Promise<string> {
  const { data: m } = await createAdminClient().from("memberships").select("id")
    .eq("hoa_id", args.hoaId).eq("user_id", args.actor.userId).eq("role", "treasurer").is("revoked_at", null).maybeSingle();
  if (!m) throw new AccessError("Only the current treasurer can hand over the role.");
  return invite({ hoaId: args.hoaId, hoaName: args.hoaName, email: args.toEmail, role: "treasurer", actor: args.actor,
    handover: { fromMembershipId: m.id, outgoingAfter: args.outgoingAfter } });
}

/** Accepts an invitation for the signed-in user. Returns the HOA id. */
export async function acceptInvitation(invitationId: string, viewer: Viewer): Promise<string> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("accept_invitation", { p_invitation: invitationId, p_user: viewer.userId });
  if (error) throw new AccessError(error.message);
  const { data: inv } = await admin.from("invitations").select("hoa_id").eq("id", invitationId).single();
  if (!inv) throw new AccessError("invitation not found");
  return inv.hoa_id;
}

export async function cancelInvitation(hoaId: string, invitationId: string, actor: Viewer) {
  const { error } = await createAdminClient().from("invitations").update({ cancelled_at: new Date().toISOString() })
    .eq("id", invitationId).eq("hoa_id", hoaId).is("accepted_at", null).is("cancelled_at", null);
  if (error) throw new AccessError(error.message);
  await audit(actor.userId, hoaId, "access.cancel_invitation", invitationId, {});
}

export async function revokeMembership(hoaId: string, membershipId: string, actor: Viewer) {
  const admin = createAdminClient();
  const { data: m } = await admin.from("memberships").select("id, role, user_id")
    .eq("id", membershipId).eq("hoa_id", hoaId).is("revoked_at", null).maybeSingle();
  if (!m) throw new AccessError("That member was not found.");
  if (m.role === "treasurer") throw new AccessError("The treasurer role moves only by handover.");
  const { error } = await admin.from("memberships").update({ revoked_at: new Date().toISOString() }).eq("id", m.id);
  if (error) throw new AccessError(error.message);
  await audit(actor.userId, hoaId, "access.revoke", m.id, { user_id: m.user_id });
}

export type MemberRow = { membershipId: string; userId: string; email: string; role: MemberRole; since: string; lastSignIn: string | null };
export type InvitationRow = { id: string; email: string; role: MemberRole; createdAt: string; isHandover: boolean };
export type AccessChange = { at: string; text: string };

const changeLabels: Record<string, string> = {
  "access.invite": "invited",
  "access.start_handover": "started a treasurer handover to",
  "access.accept_invitation": "accepted an invitation",
  "access.accept_handover": "became treasurer",
  "access.revoke": "removed a board member",
  "access.cancel_invitation": "cancelled an invitation",
};

/** Members, open invitations and recent access changes, for the Members page (treasurer only). */
export async function listMembers(hoaId: string) {
  const admin = createAdminClient();
  const [{ data: ms }, { data: invs }, { data: log }] = await Promise.all([
    admin.from("memberships").select("id, user_id, role, created_at").eq("hoa_id", hoaId).is("revoked_at", null).order("role"),
    admin.from("invitations").select("id, email, role, created_at, handover_from_membership_id")
      .eq("hoa_id", hoaId).is("accepted_at", null).is("cancelled_at", null),
    admin.from("audit_log").select("at, action, actor_user_id, details").eq("hoa_id", hoaId)
      .like("action", "access.%").order("at", { ascending: false }).limit(10),
  ]);
  const users = new Map<string, { email: string; lastSignIn: string | null }>();
  const ids = new Set<string>([
    ...(ms ?? []).map((m) => m.user_id),
    ...(log ?? []).map((l) => l.actor_user_id).filter((x): x is string => !!x),
  ]);
  await Promise.all([...ids].map(async (id) => {
    const { data } = await admin.auth.admin.getUserById(id);
    if (data.user) users.set(id, { email: data.user.email ?? "", lastSignIn: data.user.last_sign_in_at ?? null });
  }));
  const members: MemberRow[] = (ms ?? []).map((m) => ({
    membershipId: m.id, userId: m.user_id, role: m.role, since: m.created_at,
    email: users.get(m.user_id)?.email ?? "", lastSignIn: users.get(m.user_id)?.lastSignIn ?? null,
  }));
  const invitations: InvitationRow[] = (invs ?? []).map((i) => ({
    id: i.id, email: i.email, role: i.role, createdAt: i.created_at, isHandover: !!i.handover_from_membership_id,
  }));
  const changes: AccessChange[] = (log ?? []).map((l) => {
    const who = (l.actor_user_id && users.get(l.actor_user_id)?.email) || "Someone";
    const details = (l.details ?? {}) as { email?: string };
    const verb = changeLabels[l.action] ?? l.action;
    const withEmail = details.email && (l.action === "access.invite" || l.action === "access.start_handover");
    return { at: l.at, text: withEmail ? `${who} ${verb} ${details.email}` : `${who} ${verb}` };
  });
  return { members, invitations, changes };
}
