// Writes .env.local from the running local Supabase stack. The new local stack picks its ports
// automatically, so run this after `supabase start` (npm run env:local). Never prints the keys.
// .env.local is git-ignored (.env* in .gitignore).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const raw = execFileSync("npx", ["supabase", "status", "--env", "--output-format", "json"], { encoding: "utf8" });
const s = JSON.parse(raw.slice(raw.indexOf("{")));
for (const k of ["API_URL", "PUBLISHABLE_KEY", "SECRET_KEY", "MAILPIT_URL"]) {
  if (!s[k]) throw new Error(`supabase status did not report ${k}. Is the stack running? Try: npx supabase start`);
}

// Keep values the developer set by hand (Stripe test keys, CRON_SECRET, ...); refresh the stack ones.
const managed = {
  NEXT_PUBLIC_SUPABASE_URL: s.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: s.PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: s.SECRET_KEY,
  MAILPIT_URL: s.MAILPIT_URL,
  APP_URL: "http://localhost:3000",
};
const kept = existsSync(".env.local")
  ? readFileSync(".env.local", "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#") && !(l.split("=")[0] in managed))
  : [];
const out = [
  "# Written by scripts/env-local.mjs from `supabase status`. Local development only; never commit.",
  ...Object.entries(managed).map(([k, v]) => `${k}=${v}`),
  ...kept,
  "",
].join("\n");
writeFileSync(".env.local", out, { mode: 0o600 });
console.log(`Wrote .env.local (API ${s.API_URL}, inbox ${s.MAILPIT_URL}).`);
