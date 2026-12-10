// Demo data for local development only: a Dwellvia operator, one HOA (Cedar Hollow) and its treasurer.
// The roster is left for the treasurer to import (demo/cedar-hollow-roster.csv), since that is journey J1.
// Safe to run more than once. Refuses to run against anything but a local stack.
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Missing .env.local. Run: npm run env:local");
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error(`Refusing to seed a non-local database (${url}).`);

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

export const DEMO = {
  operator: "operator@dwellvia.test",
  treasurer: "treasurer@cedarhollow.test",
  hoa: { name: "Cedar Hollow HOA", state: "OR", timezone: "America/Los_Angeles" },
};

async function userId(email) {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;
  const found = data.users.find((u) => u.email === email);
  if (found) return found.id;
  const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (cErr) throw cErr;
  return created.user.id;
}

const must = ({ data, error }) => { if (error) throw error; return data; };

const operatorId = await userId(DEMO.operator);
must(await admin.from("operators").upsert({ user_id: operatorId }));

let hoa = must(await admin.from("hoas").select("id").eq("name", DEMO.hoa.name).maybeSingle());
hoa ??= must(await admin.from("hoas").insert(DEMO.hoa).select("id").single());

const treasurerId = await userId(DEMO.treasurer);
const member = must(await admin.from("memberships").select("id").eq("hoa_id", hoa.id).eq("user_id", treasurerId).is("revoked_at", null).maybeSingle());
if (!member) must(await admin.from("memberships").insert({ hoa_id: hoa.id, user_id: treasurerId, role: "treasurer", invited_by: operatorId }));

console.log(`Seeded ${DEMO.hoa.name} (${hoa.id}).`);
console.log(`Sign in at http://localhost:3000/login as ${DEMO.treasurer} (treasurer) or ${DEMO.operator} (operator);`);
console.log(`the sign-in link arrives in the local test inbox (MAILPIT_URL in .env.local).`);
