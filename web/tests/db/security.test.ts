// Database security and ledger rules, against the local Supabase stack (npm run test:db).
// Each run makes its own HOAs and users with random names, so runs don't interfere.
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const local = !!url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

type Client = SupabaseClient<Database>;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = (): Client => createClient<Database>(url, secret, opts);
const anon = (): Client => createClient<Database>(url, publishable, opts);

async function signedIn(email: string): Promise<Client> {
  const a = admin();
  const { data: link, error } = await a.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const c = anon();
  const { error: vErr } = await c.auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token });
  if (vErr) throw vErr;
  return c;
}

async function makeUser(tag: string): Promise<{ id: string; email: string }> {
  const email = `${tag}-${randomUUID().slice(0, 8)}@dbtest.test`;
  const { data, error } = await admin().auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  return { id: data.user.id, email };
}

async function makeHoa(name: string, treasurerId: string) {
  const a = admin();
  const { data: hoa, error } = await a.from("hoas").insert({ name: `${name} ${randomUUID().slice(0, 6)}`, state: "OR" }).select("id").single();
  if (error) throw error;
  await a.from("memberships").insert({ hoa_id: hoa.id, user_id: treasurerId, role: "treasurer" }).throwOnError();
  const { data: unit } = await a.from("units").insert({ hoa_id: hoa.id, label: "1" }).select("id").single().throwOnError();
  return { hoaId: hoa.id, unitId: unit.id };
}

describe.skipIf(!local)("database security (local stack)", () => {
  let treasurer: { id: string; email: string };
  let viewer: { id: string; email: string };
  let mine: { hoaId: string; unitId: string };
  let other: { hoaId: string; unitId: string };
  let asTreasurer: Client;
  let asViewer: Client;

  beforeAll(async () => {
    treasurer = await makeUser("treasurer");
    viewer = await makeUser("viewer");
    const stranger = await makeUser("other-treasurer");
    mine = await makeHoa("Mine HOA", treasurer.id);
    other = await makeHoa("Other HOA", stranger.id);
    await admin().from("memberships").insert({ hoa_id: mine.hoaId, user_id: viewer.id, role: "board_viewer" }).throwOnError();
    await admin().schema("ledger").rpc("post_entry", {
      p_hoa: other.hoaId, p_unit: other.unitId, p_kind: "charge", p_amount_cents: 18500,
      p_effective_date: "2026-01-01", p_cycle_key: "2026-Q1", p_memo: "dues", p_actor: null as unknown as string,
    }).throwOnError();
    asTreasurer = await signedIn(treasurer.email);
    asViewer = await signedIn(viewer.email);
  }, 30_000);

  it("anonymous visitors read nothing", async () => {
    for (const t of ["hoas", "units", "owners", "ledger_entries", "payments", "memberships", "balance_link_tokens"] as const) {
      const { data, error } = await anon().from(t).select("*").limit(1);
      if (!error) expect(data, t).toEqual([]); // either permission denied or no rows, never data
    }
  });

  it("a treasurer sees their own HOA and none of another HOA's data", async () => {
    const { data: hoas } = await asTreasurer.from("hoas").select("id");
    expect(hoas?.map((h) => h.id)).toEqual([mine.hoaId]);
    const { data: entries } = await asTreasurer.from("ledger_entries").select("id").eq("hoa_id", other.hoaId);
    expect(entries).toEqual([]);
    const { data: balances } = await asTreasurer.from("unit_balances").select("unit_id").eq("hoa_id", other.hoaId);
    expect(balances).toEqual([]);
  });

  it("a board member reads balances but not treasurer-only tables", async () => {
    const { data: units } = await asViewer.from("units").select("id");
    expect(units?.map((u) => u.id)).toEqual([mine.unitId]);
    const { data: log } = await asViewer.from("audit_log").select("id").eq("hoa_id", mine.hoaId);
    expect(log).toEqual([]);
    const { data: members } = await asViewer.from("memberships").select("user_id").eq("hoa_id", mine.hoaId);
    expect(members?.map((m) => m.user_id)).toEqual([viewer.id]); // only their own row
  });

  it("signed-in users can't write money tables directly", async () => {
    const ins = await asTreasurer.from("ledger_entries").insert({
      hoa_id: mine.hoaId, unit_id: mine.unitId, kind: "credit", amount_cents: -100_000, effective_date: "2026-01-01", memo: "free money",
    });
    expect(ins.error?.code).toBe("42501");
    const upd = await asTreasurer.from("hoas").update({ charges_enabled: true }).eq("id", mine.hoaId);
    expect(upd.error?.code).toBe("42501");
  });

  it("the ledger functions can't be called from the browser", async () => {
    const { error } = await asTreasurer.schema("ledger").rpc("post_entry", {
      p_hoa: mine.hoaId, p_unit: mine.unitId, p_kind: "credit", p_amount_cents: -500,
      p_effective_date: "2026-01-01", p_cycle_key: "x", p_memo: "", p_actor: treasurer.id,
    });
    expect(error).not.toBeNull();
    const accept = await asTreasurer.rpc("accept_invitation", { p_invitation: randomUUID(), p_user: treasurer.id });
    expect(accept.error).not.toBeNull();
  });

  it("ledger entries can't be changed or deleted, even by the server", async () => {
    const a = admin();
    const { data: e } = await a.from("ledger_entries").select("id").eq("hoa_id", other.hoaId).limit(1).single().throwOnError();
    const upd = await a.from("ledger_entries").update({ amount_cents: 1 }).eq("id", e.id);
    expect(upd.error).not.toBeNull();
    const del = await a.from("ledger_entries").delete().eq("id", e.id);
    expect(del.error).not.toBeNull();
  });

  it("charges a dues cycle once, however often the job runs", async () => {
    const rpc = () => admin().schema("ledger").rpc("post_entry", {
      p_hoa: mine.hoaId, p_unit: mine.unitId, p_kind: "charge", p_amount_cents: 18500,
      p_effective_date: "2026-04-01", p_cycle_key: "2026-Q2", p_memo: "dues", p_actor: null as unknown as string,
    });
    const first = await rpc();
    const second = await rpc();
    expect(first.data).toBeTruthy();
    expect(second.error).toBeNull();
    expect(second.data).toBeNull();
    const { count } = await admin().from("ledger_entries").select("id", { count: "exact", head: true })
      .eq("unit_id", mine.unitId).eq("cycle_key", "2026-Q2");
    expect(count).toBe(1);
  });

  it("payment states only move forward, and a duplicate event posts nothing", async () => {
    const pi = `pi_dbtest_${randomUUID().replaceAll("-", "")}`;
    const ev = (status: Database["public"]["Enums"]["payment_status"]) => admin().schema("ledger").rpc("record_payment_event", {
      p_hoa: mine.hoaId, p_unit: mine.unitId, p_payment_intent_id: pi, p_method: "ach", p_amount_cents: 18500,
      p_status: status, p_failure_reason: null as unknown as string,
    }).single();
    expect((await ev("processing")).data?.applied).toBe(true);
    expect((await ev("succeeded")).data?.applied).toBe(true);
    expect((await ev("succeeded")).data?.applied).toBe(false); // Stripe retried the webhook
    expect((await ev("processing")).data?.applied).toBe(false); // arrived late, out of order
    const { data: pays } = await admin().from("ledger_entries").select("amount_cents").eq("unit_id", mine.unitId).eq("kind", "payment");
    expect(pays).toEqual([{ amount_cents: -18500 }]);
  });
});
