# ARCHITECTURE: Dwellvia Phase 1

Status: DRAFT (under /plan-eng-review). A **test-mode MVP is built** in `web/` (R6, 2026-12-10); real HOAs, live Stripe and production stay blocked by GATE-1 + BUILD-1.
Review target: `/Users/user/Desktop/Dwellvia/PRD.md` (sha256 2ff01dc02f9bb6783baebee0095ce4fc51e03b7da58e06438d0ed9c750f2b56d, reviewed by /plan-ceo-review 2026-12-09). The PRD is the plan of record; it is referenced here rather than copied.
Binding decisions inherited from the PRD: PAY-1, PAY-1b, ACH-1, LATE-1, SURFACE-1, LEGAL-1, GATE-1, BUILD-1, HYGIENE-1..5.

> **Build gate (R1/D1):** this is a design only. Nothing here is built until **GATE-1** passes (≥2 boards paid ≥2 months net of refunds, or completed one full dues cycle, by 2027-03-31) **and** the **BUILD-1** comparison marks which modules need custom code. BUILD-1 now compares three candidates (D7): existing HOA software, **Stripe Invoicing/Subscriptions on each HOA's connected account**, and this custom design. Modules a candidate covers (likely notices, reminders, balance-links, matching) are dropped from the build, not built twice. Ledger, late fees per written policy, reports, access and console stay custom in every outcome.

## 0. Build status: test-mode MVP (R6)

On 2026-12-09 the owner chose to **build now, in test mode**, ahead of GATE-1 (R6). The build lives in `web/` (run steps: `web/README.md`). The override is narrow:
- **Stripe test mode only.** `STRIPE_SECRET_KEY` must be empty or start with `sk_test_`/`rk_test_`; the server refuses to run with a live key (environment check in `web/src/lib/env.ts`).
- **No real HOA data, no production deploy** without the owner's explicit approval. Demo data uses `.test` addresses.
- GATE-1 and BUILD-1 still decide what goes to real boards; this build is for demos to boards and for BUILD-1's like-for-like comparison.

**Where the build differs from this design:**

| Design | Build | Why |
|---|---|---|
| Ledger functions in a non-exposed `private` schema (§2, D6 SEC) | Schema `ledger`, listed in the API's exposed schemas, but `USAGE` and `EXECUTE` granted **only** to `service_role` | supabase-js can only call functions in an exposed schema. Browser roles get "permission denied"; `tests/db/security.test.ts` proves it |
| Stripe Checkout for every payment | Also a **built-in test checkout** (`/b/test-checkout`) used when no Stripe key is set; refused in production unless `DWELLVIA_ALLOW_TEST_GATEWAY=1` | Lets the whole flow run and be tested with no Stripe account. It goes through the same `ledger.record_payment_event` path as real webhooks |
| Transactional email provider with bounce webhooks | Local test inbox (Mailpit) via its HTTP API; SMTP fallback | No mail leaves the machine. A real provider is required before any real owner gets mail |
| Fixed local ports | Supabase's new local stack (automatic ports); `npm run env:local` writes `.env.local` from `supabase status` | One stack per worktree, no port clashes |
| Vercel Cron | `GET /api/cron/daily` (needs `Authorization: Bearer $CRON_SECRET`) plus a "Run today's dues job now" button; **no schedule configured yet** | Scheduling is set up with the first (approved) deploy; Vercel Schedules replaces Cron Jobs for new work |

**Built and tested:** F1 roster import and opening-balance approval, dues schedule and the daily dues job (charges + notices, idempotent), F2 owner balance links (token moved to an httpOnly cookie, 30-day expiry, re-send), card and bank payments with the forward-only state machine, returned payments (owner + treasurer emailed, exception opened), F3 checks with deposit confirmation, LATE-1 late-fee policy entry and fees, F8 monthly report and CSV export, members, board invitations and treasurer handover (J6), Stripe Connect onboarding and webhook handler (account.updated, payment_intent.processing/succeeded/payment_failed, charge.dispute.created/closed).

**Not built yet:** Dwellvia's own billing (`/api/billing/webhook`, `hoa_billing`); reminder steps after the dues notice; the daily Stripe `reconcile` job; refunds (`charge.refunded`); the 10-day unconfirmed-check exception; email bounce webhooks; the operator console beyond adding an HOA; `time_logs`; the lint rule on table writes; alerts and runbooks (§9). Stripe flows have **not** been run against Stripe test mode (T-STRIPE): only the built-in test checkout has.

**Verification (2026-12-10):** type check 0 errors; lint 0 errors; 24 unit tests, 8 database security tests (RLS, browser roles can't write or call ledger functions, append-only ledger, one charge per cycle, forward-only payments, duplicate events), 5 Playwright journeys (treasurer onboarding to notices, owner card payment, bank payment returned, check + report + export, board member limits).

## 1. Stack (R2/D3)

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript, `strict: true` | CLAUDE.md |
| Web app | Next.js (App Router) on Vercel | One responsive web app (SURFACE-1) |
| Database | Supabase Postgres | Relational money data; row-level security (RLS) |
| Sign-in | Supabase Auth magic links, invite-only (`shouldCreateUser: false`) | No passwords for volunteer treasurers |
| Payments | Stripe Connect, direct charges on each HOA's own account (HOA = merchant of record) | PAY-1 |
| Dwellvia's own billing | Stripe Billing on Dwellvia's platform account (customer = HOA, $4/home/month) | PRD §7 |
| Email | Transactional email provider with bounce webhooks; SPF/DKIM/DMARC on the sending domain | PRD Review §3 (spoofed notices) |
| Scheduled jobs | Vercel Cron → protected route handlers | Reminders, daily reconcile |
| Tests | Vitest (unit, integration against local Supabase), Playwright (browser E2E), Stripe test mode + Stripe CLI webhook forwarding (headless E2E) | CLAUDE.md: E2E for critical journeys; test accounts for payments |

Secrets (Stripe secret key, webhook secrets, Supabase service-role key, cron secret, email API key) live only in server environment variables, never in client bundles or the repo.

## 2. Module map (D2: original arrangement, ~12 modules, one modular monolith)

```
src/modules/
  onboarding/      F1  roster CSV import, dues schedule, opening balances, late-fee policy
  connect/         F2  Stripe Connect account onboarding + status (charges_enabled)
  ledger/          F3  ★ ONLY writer of ledger_entries and payments (R3/D4)
  notices/         F4  dues notices with per-owner pay links
  matching/        F5  unmatched-payment queue; attaches payments via ledger API
  reminders/       F6  reminder sequences; pauses while a payment is pending (ACH-1)
  balance-links/   F7  owner tokens: expire, balance only (HYGIENE-5)
  reports/         F8  board report + CSV export
  access/          F9  memberships, invites, treasurer handover (J6)
  console/         F10 operator console: HOAs, exceptions, time log
  stripe-webhooks/     ingress: verify signature, dedupe, parse → domain event → ledger
  scheduler/           cron entry points: dues cycle, reminders, daily reconcile
```

**Module rules (red flags 2, 5, 7, 8):**
- Each module exposes only `index.ts`. A lint rule (`no-restricted-imports`) fails the build on deep imports such as `modules/ledger/internal/*`.
- Only `ledger/` writes `ledger_entries` and `payments`. This is enforced twice: by the lint rule on table writes, and in the database (D6 SEC). The `ledger_*` functions live in a `private` schema that Supabase's API does **not** expose; `EXECUTE` is granted only to the server's service role; `anon` and `authenticated` have no INSERT/UPDATE/DELETE on any money table. Each function re-checks that the acting user (passed from the server) has the right role for that `hoa_id`.
- Stripe types never leave `stripe-webhooks/` or `connect/`; they're parsed into domain types (`PaymentEvent`, `AccountStatus`) at the boundary.
- Enums (entry kinds, payment states, roles) are defined once in SQL; TypeScript types are generated from the database (`supabase gen types`), not hand-copied.

```
                     ┌──────────── Next.js (Vercel) ─────────────┐
 Treasurer/Operator ─┤ UI + server actions ─► onboarding, access, │
   (magic link)      │                         console, reports   │
 Owner (token link) ─┤ /b/[token] ─► balance-links ─► Checkout    │──► Stripe (HOA's connected account)
                     │                                            │        │ webhooks
 Stripe ─────────────┤ /api/stripe/webhook ─► stripe-webhooks ────┼──► ledger ◄── matching, reminders,
 Vercel Cron ────────┤ /api/cron/* ─► scheduler ─► notices/reminders        notices (read balances)
                     └───────────────┬────────────────────────────┘
                                     ▼
                        Supabase Postgres (RLS) ◄── email provider bounce webhooks
```

## 3. Data model (Postgres)

All money is **integer cents**. Every tenant table has `hoa_id` and an RLS policy. `ledger_entries` is append-only (a trigger rejects `UPDATE`/`DELETE`).

```sql
hoas(id uuid pk, name, state char(2), timezone,
     stripe_account_id text unique null, charges_enabled bool default false,
     sends_paused bool default false, created_at)

operators(user_id uuid pk references auth.users)                       -- Dwellvia staff
memberships(id pk, hoa_id fk, user_id fk auth.users,
     role enum('treasurer','board_viewer'), invited_by, created_at, revoked_at null,
     unique(hoa_id, user_id) where revoked_at is null)

units(id pk, hoa_id fk, label, address)
owners(id pk, hoa_id fk, name, email, created_at)
unit_ownerships(id pk, hoa_id fk, unit_id fk, owner_id fk, start_date, end_date null)  -- home sold mid-cycle
     -- D6 PAY: balances belong to the unit; on a sale, arrears stay with the unit unless the treasurer posts a transfer (credit + charge pair with memo)

dues_schedules(id pk, hoa_id fk, amount_cents int > 0,
     frequency enum('monthly','quarterly','annual'), first_due_date, active bool)

late_fee_policies(id pk, hoa_id fk, source_document_url, grace_days int >= 0,
     fee_type enum('flat','percent'), fee_cents int null, fee_bps int null, max_fee_cents int null,
     notice_wording text, approved_by_user_id fk, approved_at, effective_from, superseded_at null)
     -- LATE-1: active = effective_from ≤ today AND superseded_at IS NULL; at most one active per HOA; none ⇒ no late fees, ever

refunds(id pk, hoa_id fk, payment_id fk, stripe_refund_id text unique, amount_cents int > 0, created_at)   -- D6 PAY: partial/multiple refunds

opening_balance_approvals(id pk, hoa_id fk, approved_by_user_id fk, approved_at, source_file_hash)   -- D6 PAY

payments(id pk, hoa_id fk, unit_id fk null, owner_id fk null,
     stripe_payment_intent_id text unique null, method enum('card','ach','check'),
     amount_cents int > 0,
     status enum('processing','succeeded','failed','disputed','dispute_won','refunded','partially_refunded'),
     match_status enum('matched','unmatched'), created_at, settled_at null)
     -- written only by ledger/

ledger_entries(id pk, hoa_id fk, unit_id fk, owner_id fk null,
     kind enum('charge','late_fee','payment','payment_reversal','credit','adjustment'),
     amount_cents int,           -- + increases what is owed, − decreases it
     effective_date date, cycle_key text null, payment_id fk null,
     reverses_entry_id fk null unique, refund_id fk null, memo, created_by, created_at,
     unique (hoa_id, unit_id, kind, cycle_key) where kind in ('charge','late_fee'))   -- D6 JOBS: no double charges
     -- append-only; written only by ledger/ via ledger_post_entry()
     index (hoa_id, unit_id, effective_date)

stripe_events(id text pk /* Stripe event id */, account_id text, type text,
     payload jsonb, received_at, processed_at null, error text null)
     -- idempotency: insert-if-absent; payload is read/written whole ⇒ JSON is fine

notices(id pk, hoa_id fk, owner_id fk, unit_id fk,
     kind enum('dues','reminder','late_fee','payment_failed','receipt'),
     cycle_key text, step int, provider_message_id text null,
     status enum('queued','sent','bounced','failed'), sent_at null,
     unique(hoa_id, unit_id, kind, cycle_key, step))      -- no double sends

balance_link_tokens(id pk, hoa_id fk, unit_id fk, token_hash bytea unique,
     expires_at, revoked_at null, last_used_at null)

exceptions(id pk, hoa_id fk, kind enum('unmatched_payment','bounce','payment_failed',
     'dispute','balance_mismatch'), ref_id, status enum('open','resolved'),
     opened_at, resolved_at null, resolved_by null)

hoa_billing(hoa_id pk fk, stripe_customer_id text unique, subscription_status text, homes_billed int, paid_months int, refunded_cents int, updated_at)   -- D6 OPS: GATE-1 evidence

time_logs(id pk, operator_id fk, hoa_id fk, minutes int > 0, activity, logged_at)
audit_log(id pk, actor_user_id, hoa_id, action, entity, entity_id, details jsonb, at)
```

**Derived, never stored by hand:** `balance_due(unit) = SUM(ledger_entries.amount_cents)`; `pending(unit) = SUM(payments.amount_cents WHERE status='processing')`. Both are SQL views.

## 4. Payment state machine (ACH-1, owned by `ledger/`)

```
                       (card)
 checkout ─► processing ──────────────► succeeded ──dispute──► disputed ──won──► dispute_won
   (ACH)        │   ▲ reminders paused      │ ledger: +payment     │ ledger: +payment_reversal   │ ledger: +payment (re-post)
                │                           │                      ▼ notify owner + treasurer
                └─failed──► failed ─────────┴─refund (in HOA's Stripe)─► partially_refunded / refunded
                                                  (ledger: one +payment_reversal per refund row, for that refund's amount)
                     ledger: no entry (never posted); notify owner + treasurer; reminders resume
```
- Only `succeeded` posts a `payment` entry; `processing` money shows as "pending", never as paid.
- Reminders pause only when pending ≥ amount due; a small pending payment doesn't stop reminders for the rest (D6 PAY).
- A dispute after a partial refund reverses only the not-yet-refunded amount.
- Transitions only move forward. A late `processing` event after `succeeded` is ignored, and every applied event is recorded in `stripe_events`.
- Invalid: `succeeded → processing`, `failed → succeeded` without a new PaymentIntent, editing any posted entry. The forward-only check in `ledger_record_payment_event()` plus the append-only trigger prevent these.

## 5. Authentication and authorization

| Actor | How they authenticate | What they can do |
|---|---|---|
| Treasurer | Magic link (invite-only) + active `memberships` row, role `treasurer` | Read everything for their HOA; import roster; approve opening balances; set late-fee policy; record checks; invite/revoke board members; export |
| Board viewer | Magic link + membership role `board_viewer` | Read reports and ledger for their HOA |
| Operator | Magic link + `operators` row | All HOAs via logged server functions (each read written to `audit_log`); send cycles; resolve exceptions; log time |
| Owner | No account. Balance-link token: 32 random bytes, stored hashed, expires after 30 days, revocable; exchanged on first open for a short-lived HttpOnly cookie, then removed from the URL (D6 PAY) | See their unit's balance (no name or address) and pay it; request a fresh link by email |
| Stripe | Webhook signature (Connect endpoint secret) | Deliver events |
| Cron | `Authorization: Bearer <CRON_SECRET>` | Trigger jobs |

**RLS (D6 SEC):** browser clients (`anon`/`authenticated`) may only `SELECT`; every INSERT/UPDATE/DELETE from them is denied by policy, so all writes go through server code. Read policies differ by role: `board_viewer` reads reports and ledger only; `treasurer` also reads members and settings. Every tenant table has `hoa_id IN (SELECT hoa_id FROM memberships WHERE user_id = auth.uid() AND revoked_at IS NULL) OR auth.uid() IN (SELECT user_id FROM operators)` for `SELECT`. Writes go through server actions using RLS-scoped clients. The service-role client is confined to `stripe-webhooks/`, `scheduler/`, `ledger/`, `balance-links/` (owners have no account; the server resolves the token and reads one unit) and `access/` (admin API to create invited users, since magic links use `shouldCreateUser: false`). It is never imported in client components. **Operator reads** of owner data go through logged server functions (not direct RLS reads), so each one is written to `audit_log`.

**Handover (J6):** the outgoing treasurer invites the successor (or the operator does on the board's instruction). The successor accepts, the old membership gets `revoked_at`, and the action goes into `audit_log`.

## 6. APIs

**External route handlers (HTTP):**

| Method + path | Caller | Does |
|---|---|---|
| `POST /api/stripe/webhook` | Stripe | Verify signature on raw body → insert-if-absent into `stripe_events` → parse → `ledger.recordPaymentEvent` / `connect.updateStatus` → 200. Unknown types: store + 200 |
| `GET /b/[token]` | Owner | Validate token (hash lookup, not expired/revoked) → set short-lived HttpOnly cookie → redirect to `/b` (token leaves the URL, so it isn't kept in logs or Referer headers) → show balance, pending amount, pay button |
| `POST /b/pay` | Owner (cookie session) | Create a Checkout Session on the HOA's connected account (direct charge, card + US bank account) for `balance_due − pending`; if that is ≤ 0, show "nothing due" / "payment in progress" instead; metadata `hoa_id`, `unit_id`; redirect (D6 PAY) |
| `POST /b/new-link` | Owner | Email a fresh link to the unit's owner on file (rate-limited; same response whether or not the email exists) |
| `GET /api/cron/dues-cycle`, `/api/cron/reminders`, `/api/cron/reconcile` | Vercel Cron | Idempotent jobs (see §7) |
| `POST /api/billing/webhook` | Stripe (Dwellvia's platform account, separate secret) | Dwellvia's own subscription events (`invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`) → `hoa_billing` status; feeds GATE-1 and churn metrics (D6 OPS) |
| `POST /api/email/events` | Email provider | Verify signature → mark notice bounced → open exception |
| `GET /connect/return`, `/connect/refresh` | Stripe Account Links | Refresh account status; resume onboarding |
| `GET /api/hoas/[id]/export.csv` | Treasurer, operator | Ledger export (RLS-scoped) |

**Internal module APIs (typed server functions; UI calls them via server actions):**
- `ledger`: `postCharge`, `postLateFee`, `recordPaymentEvent`, `recordCheck`, `postCredit`, `reverse(entryId, reason)`, `balance(unitId)`, `statement(unitId)`
- `onboarding`: `importRoster(csv)` → preview with row errors → `commitRoster`; `setDuesSchedule`; `proposeOpeningBalances` → `approveOpeningBalances` (treasurer only); `setLateFeePolicy`
- `connect`: `createOnboardingLink(hoaId)`, `updateStatus(accountId)`
- `notices`: `sendCycle(hoaId, cycleKey)` (refuses if `sends_paused`, `charges_enabled = false`, or no `opening_balance_approvals` row)
- `matching`: `listUnmatched(hoaId)`, `attach(paymentId, unitId)` → calls `ledger`
- `reminders`: `runDue(now)`
- `balance-links`: `issue(unitId)`, `revoke(tokenId)`, `resolve(token)`
- `reports`: `monthly(hoaId, month)`, `exportCsv(hoaId)`
- `access`: `invite`, `accept`, `revoke`, `handover`
- `console`: `listHoas`, `listExceptions`, `resolveException`, `logTime`, `pauseSends(hoaId, on)`

## 7. Integrations and jobs

**Stripe Connect (PAY-1):** HOA onboarding uses Account Links. The HOA is the merchant of record and liable for its own refunds and disputes (direct charges). Events handled: `checkout.session.completed`, `payment_intent.processing`, `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.dispute.created`, `charge.dispute.closed`, `charge.refunded`, `account.updated`. The ACH lifecycle `processing → succeeded | payment_failed` is confirmed in Stripe's testing docs. The exact dispute and return behavior for US bank-account payments must be verified in Stripe test mode before build (T-STRIPE).

**Phase 0 → Phase 1 migration (PAY-1b):** HOAs on standard Stripe accounts with operator team access are moved to Connect. Whether an existing account can be connected (OAuth) or must be re-onboarded through Account Links is **unverified**; T-STRIPE checks it in test mode before build (D6 OPS). The Phase 0 spreadsheet is imported as approved opening balances; the first Phase 1 cycle runs alongside the spreadsheet for one pilot HOA (PRD rollout).

**Jobs (all idempotent):**
- `dues-cycle` (daily, D6 JOBS): for each HOA, post every charge **due on or before today in the HOA's timezone and not yet posted** → `ledger.postCharge` (the unique key makes reruns and overlapping runs no-ops), then `notices.sendCycle`. A missed run is caught up by the next one.
- `reminders` (daily): for units past due + step offset, with no `processing` payment → late fee only if an active policy says so (LATE-1) → reminder notice. The unique key on `notices` prevents a rerun sending twice.
- `reconcile` (daily): compare Stripe's balance transactions per HOA with `payments`; open a `balance_mismatch` exception on any difference. This is the Phase 1 successor of HYGIENE-1's daily check. **Checks** (D6 OPS): the treasurer confirms each bank deposit in the monthly report; check entries without a confirmed deposit after 10 days open an exception.

## 8. Testing strategy

| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest | Late-fee calculation per policy (flat, percent, cap, grace, no policy ⇒ 0); payment state transitions (allowed + rejected); balance math; CSV roster parsing (bad rows, duplicates, unicode) |
| DB integration | Vitest + local Supabase | RLS: HOA A's treasurer can't read HOA B; revoked member sees nothing; board_viewer can't read members/settings; `authenticated` can't INSERT/UPDATE/DELETE any table; `private.ledger_*` not callable through the Supabase API (D6 SEC); append-only trigger rejects UPDATE/DELETE; unique charge key rejects a second charge per cycle (D6 JOBS) |
| Headless E2E | Stripe test mode + Stripe CLI forwarding | Balance-link server path reads exactly one unit (D6 SEC); second pay attempt while processing is refused; partial refund then dispute reverses the right amounts (D6 PAY); billing webhook updates `hoa_billing` (D6 OPS); ACH processing → succeeded posts once; processing → failed posts nothing and notifies; duplicate and out-of-order webhooks are no-ops; dispute posts a reversal; reminders pause while pending |
| Browser E2E | Playwright | Owner: open link → pay (card + test bank account) → see pending/paid; Treasurer: invite → import roster → approve balances → export; expired link shows a safe error |

## 9. Observability
- Structured logs on every webhook, job run and ledger write (`hoa_id`, `unit_id`, `stripe_event_id`, outcome).
- Alerts: a cron job that didn't run within 26 h (D6 JOBS); webhook failures or signature errors; `stripe_events` with `processed_at` null after 15 min; bounces; returned/failed payments; exceptions open > 2 days; a cron job that didn't run.
- Dashboard: the PRD's §8 metrics (operator minutes/home, on-time rate, open exceptions).
- Runbook: one page per alert.

## Decision ledger

### R1: How much of Phase 1 to design now
Finding: 1, P1, confidence 9/10, PRD.md:96 (BUILD-1: "Build custom only for the capabilities ... existing tools can't deliver"; "/plan-eng-review reviews the result before any build"), reviewer: Claude
Plan baseline: PRD T6 runs this review after GATE-1 and the BUILD-1 comparison (PRD.md:96, Implementation Tasks T5/T6)
Runtime evidence: GATE-1 not passed (no paying boards; PRD.md:21); BUILD-1 not run
Comparison grid:
Commitment | Source | Current | A | B | C
What gets designed | User request: APIs, schema, auth, integrations, tests | — | all of F1–F10 | ledger core + console only (F3, F5, F6, F10) | nothing until gate
Build allowed | GATE-1, BUILD-1 | blocked | still blocked until GATE-1 + BUILD-1 | still blocked | still blocked
Rework risk | BUILD-1 may pick existing software | — | some design discarded | low | none
Usefulness now | — | — | full blueprint; makes BUILD-1 a like-for-like comparison | partial blueprint | none
Question D1:
D1 — R1: How much of Phase 1 should ARCHITECTURE.md design now, given that the PRD blocks building until 2 boards pay (GATE-1) and existing HOA software is tried first (BUILD-1)? Recommendation: A, because a design costs hours, not months, and having the full blueprint makes the BUILD-1 comparison concrete (you'll know exactly which pieces an existing tool replaces); every option keeps the build blocked. Note: options differ in kind, not coverage — no completeness score.
Header: Design scope
Options:
A) A: Full design, build blocked (recommended)
Design all of F1–F10 now; the document states that nothing is built until GATE-1 passes and BUILD-1 marks which pieces need custom code. Effort M, risk low. ✅ Complete blueprint ✅ Makes BUILD-1 a like-for-like test ❌ Parts may be discarded if existing tools win
B) B: Core only
Design only the pieces most likely custom under any outcome: ledger (F3), matching (F5), reminders (F6), operator console (F10). Effort S, risk low. ✅ Least rework ✅ Faster ❌ No design for onboarding, Stripe Connect, balance links or auth
C) C: Wait for the gate
No architecture until GATE-1 passes. Effort S, risk medium. ✅ Zero wasted design ✅ Matches PRD timing exactly ❌ Doesn't deliver what you asked for today

State: approved
Actual answer: A) A: Full design, build blocked (recommended) — user answer to D1, 2026-12-09
Accepted scope: Design all of F1–F10 in this document; no build until GATE-1 passes and BUILD-1 marks which pieces need custom code.
History: pending → approved (D1)

### Scope record (Scope Challenge B)
feature answers: D1 → A (full design of F1–F10, build blocked); structure: Original arrangement (~12 modules: one per F1–F10 + webhook ingress + scheduler) — user answer to D2, 2026-12-09; accepted scope: design all F1–F10 as ~12 modules of one modular monolith; pending remedies: STACK-1

### R2: STACK-1 — technology stack
Finding: 2, P1, confidence 8/10, CLAUDE.md:15-16 ("Prefer a modular monolith", "Use TypeScript with strict type checking"); PRD.md SURFACE-1 (one responsive web app); PRD §Review Section 3 (cross-tenant access must be prevented), reviewer: Claude
Plan baseline: no stack chosen
Runtime evidence: Supabase docs — signInWithOtp with shouldCreateUser:false restricts magic links to invited users; RLS policies restrict rows using auth.uid() (context7 /websites/supabase)
Comparison grid:
Commitment | Source | Current | A | B | C
Language | CLAUDE.md | — | TypeScript strict | TypeScript strict | Ruby/Python
Web app | SURFACE-1 | — | Next.js | Next.js | Rails/Django
Database | — | — | Postgres (Supabase) | Postgres (managed, e.g. Neon) | Postgres
Tenant isolation | Review §3 | — | app code + database RLS policies | app code only | app code only
Sign-in | treasurer/operator login | — | Supabase Auth magic links, invite-only | Auth.js magic links | framework auth
Services to run | solo founder | — | Supabase + Vercel + Stripe + email | DB + Vercel + auth lib + Stripe + email | server + DB + Stripe + email
Question D3:
D3 — R2: Which stack should Phase 1 use? Recommendation: A, because Supabase gives Postgres, invite-only magic-link sign-in and database-enforced tenant isolation (row-level security) in one service, so a bug in app code can't show HOA A's owners to HOA B's treasurer; Next.js + TypeScript strict follows CLAUDE.md. Note: options differ in kind, not coverage — no completeness score.
Header: Stack
Options:
A) A: Next.js + Supabase (recommended)
TypeScript strict, Next.js on Vercel, Supabase (Postgres, Auth magic links, row-level security), Stripe, a transactional email provider. Effort M, risk low. ✅ Tenant isolation enforced in the database ✅ Fewest services ❌ Ties auth and data to Supabase
B) B: Next.js + plain Postgres
TypeScript strict, Next.js, managed Postgres, Auth.js for magic links, Stripe, email provider. Effort M, risk medium. ✅ No platform lock-in ✅ Standard parts ❌ Tenant isolation only in app code; one more library to secure
C) C: Rails or Django
Server-rendered framework with built-in auth and jobs. Effort M, risk medium. ✅ Batteries included ✅ Mature job systems ❌ Breaks CLAUDE.md's TypeScript rule

State: approved
Actual answer: A) A: Next.js + Supabase (recommended) — user answer to D3, 2026-12-09
Accepted scope: TypeScript strict; Next.js on Vercel; Supabase (Postgres, Auth magic links invite-only, row-level security); Stripe; a transactional email provider.
History: pending → approved (D3)

### R3: LEDGER-1 — how balances are stored and who may change them
Finding: 3, P1, confidence 8/10, PRD.md ACH-1 (pending/settled/returned, automatic reversal) + D2 structure answer (~12 modules: notices, matching, reminders, payments, late fees, onboarding can all touch money), reviewer: Claude
Plan baseline: PRD F3 "Owner ledger: charges, payments (pending / settled / returned), credits, history"; storage and write ownership unspecified
Runtime evidence: none (no code)
Comparison grid:
Commitment | Source | Current | A | B
Balance storage | Data-model preference: integrity rules drive storage | unspecified | append-only ledger_entries; balance = SUM, never stored by hand | mutable balance column per owner, updated by each module
Who writes money rows | D2 (12 modules) | unspecified | only the Ledger module (one service API); other modules call it | any module updates balances
Corrections | ACH-1 reversal | unspecified | new reversing entry; nothing is edited or deleted | edit/overwrite the row
Audit trail for treasurer/attorney | J4 disputes, J5 export | unspecified | complete by construction | needs a separate history table
Module count | D2 | ~12 | ~12 (unchanged) | ~12 (unchanged)
Question D4:
D4 — R3: How should owner balances be stored and changed, now that ~12 modules exist? Recommendation: A, because an append-only ledger written only by the Ledger module means an ACH return is a new reversing entry (never an edit), every dispute has a full history, and no other module can silently change what an owner owes; it keeps your 12-module structure. Note: options differ in kind, not coverage — no completeness score.
Header: Ledger
Options:
A) A: Append-only, single writer (recommended)
Money lives in an append-only ledger_entries table; balances are computed from it; only the Ledger module may insert entries, and corrections are reversing entries. Effort M, risk low. ✅ Full audit trail for disputes and exports ✅ ACH-1 rules enforced in one place ❌ Balance needs a SUM query (fine at 1,000 homes)
B) B: Balance column, any module
Each owner has a balance column that modules update directly, with a separate history log. Effort S, risk high. ✅ Simple reads ✅ Fewer joins ❌ Any module bug can silently change what an owner owes

State: approved
Actual answer: A) A: Append-only, single writer (recommended) — user answer to D4, 2026-12-09
Accepted scope: Append-only ledger_entries table; balances computed from it; only the Ledger module inserts entries; corrections are reversing entries.
History: pending → approved (D4)

### R4: FIXES-1 — correctness and security fixes from the outside voice
Finding: outside voice #1 (Critical), #2, #3, #4 (High), #6–#13 (Medium/Low), confidence 8/10, ARCHITECTURE.md §2, §3, §5, §6, §7, reviewer: Claude subagent (native fallback)
Plan baseline: D4 "only the Ledger module inserts entries" (enforced in DB); §5 SELECT-only RLS; §7 "due today" jobs
Runtime evidence: Supabase exposes public-schema functions via its API (reviewer claim, consistent with PostgREST behavior; verify in local Supabase before build)
Comparison grid: each fix is independently selectable (multi-select D6)
Fix | Findings | What changes
SEC: lock ledger RPCs + write RLS + roles | #1, #2, #6, #12 | ledger functions move to a non-exposed `private` schema callable only by the server's service role; RLS denies all direct INSERT/UPDATE/DELETE from anon/authenticated; per-role policies (treasurer vs board_viewer); service-role use extended to balance-links + access (admin invites); operator reads go through logged server functions
JOBS: no double charges, no skipped cycles | #3, #4 | unique (hoa_id, unit_id, kind, cycle_key) on charge + late_fee entries; jobs post "due on or before today and not yet posted" in the HOA's timezone; alert when a job misses a run; check Vercel cron limits
PAY: pay-flow + refund + schema gaps | #7, #8, #11 | pay button disabled/limited while a payment is processing; zero/credit balance shows "nothing due"; token moved out of the URL path into a POST-exchanged short-lived cookie, with "send me a new link" flow; partial refunds as separate reversal entries (refunds table); reminders pause only if pending ≥ amount due; add opening_balance_approvals, policy active flag, arrears stay with the unit by default (treasurer can move)
OPS: platform billing + migration check + reconcile | #9, #10, #13 | separate webhook endpoint/secret for Dwellvia's own billing events; T-STRIPE also verifies how Phase 0 standard accounts move to Connect; reconcile covers checks via treasurer-confirmed deposits
Question D6:
D6 — R4: Which correctness and security fixes from the independent review go into the design? Tick each to accept. Recommendation: all four, because #1 means the database-enforced single-writer rule you approved in D4 can currently be bypassed from a browser, #3 lets a rerun double-charge an owner, and the rest close real gaps in money handling; none adds a feature. Note: options differ in kind, not coverage — no completeness score.
Header: Fixes
Options (multi-select):
A) SEC: lock ledger + write RLS (#1,#2,#6,#12)
B) JOBS: no double charges/skips (#3,#4)
C) PAY: pay-flow + refunds + schema (#7,#8,#11)
D) OPS: billing hooks, migration, reconcile (#9,#10,#13)

State: approved
Actual answer: A, B, C, D (all four ticked) — user answer to D6, 2026-12-09
Accepted scope: SEC, JOBS, PAY and OPS fixes exactly as listed in this record's grid; applied in §2, §3, §5, §6, §7, §8.
History: pending → approved (D6)

### R5: BUILD-2 — add Stripe Invoicing to the build-vs-buy comparison
Finding: outside voice #5 (High, strategic), confidence 7/10, PRD.md:96 (BUILD-1 compares only HOA software), reviewer: Claude subagent; Stripe docs (context7): hosted invoice page with ACH Direct Debit + card; automatic reminders for unpaid recurring invoices; emails on requires_action
Plan baseline: BUILD-1 = existing HOA software vs custom
Comparison grid:
Commitment | Source | Current | A | B
BUILD-1 candidates | PRD BUILD-1 | HOA software vs custom | HOA software vs Stripe Invoicing/Subscriptions on the HOA's connected account vs custom | unchanged
Modules possibly replaced | §2 | — | notices, reminders, balance-links, matching, much of the state machine | none
Still custom either way | LATE-1, D4 | — | ledger, late fees per written policy, reports, access, console | all 12
Question D7:
D7 — R5: Should the build-vs-buy step (BUILD-1) also test Stripe Invoicing/Subscriptions on each HOA's own account? Recommendation: A, because Stripe already provides hosted pay pages, ACH, and reminders for recurring invoices, which could remove 4–5 of your 12 modules; this design stays as the fallback. Note: options differ in kind, not coverage — no completeness score.
Header: Invoicing
Options:
A) A: Add Invoicing to BUILD-1 (recommended)
Run the BUILD-1 cycle with Stripe Invoicing/Subscriptions as a third candidate; build custom only what neither it nor HOA software covers. Effort S, risk low. ✅ May cut about half the modules ✅ Stripe already handles ACH lifecycle and reminders ❌ Owner experience follows Stripe's pages and emails
B) B: Keep BUILD-1 as is
Compare only HOA software vs custom. Effort S, risk medium. ✅ Full control of owner experience ✅ No change to the PRD ❌ May build modules Stripe already provides

State: approved
Actual answer: A) A: Add Invoicing to BUILD-1 (recommended) — user answer to D7, 2026-12-09
Accepted scope: BUILD-1 gains a third candidate (Stripe Invoicing/Subscriptions on the HOA's connected account); this design is the fallback for whatever neither covers. PRD BUILD-1 text updated.
History: pending → approved (D7)

Approval readiness: PASS — R1 (D1), Scope record (D2), R2 (D3), R3 (D4), R4 (D6: A, B, C, D), R5 (D7). Section 1 findings 2–3 are implementations of PRD ACH-1 and the D1 design scope; finding 4 and the OAuth migration path are verification tasks (T-STRIPE), not decisions.

### R6: BUILD-NOW — build a test-mode MVP before GATE-1

Plan baseline: R1/D1 kept the build blocked until GATE-1 + BUILD-1.
Decision (owner, 2026-12-09): build a working MVP now, **Stripe test mode only, no real HOA data, no production deploy**; Next.js web app (not Expo, keeping D3/D5); local Supabase in Docker for development and security tests.
Why: a working demo to show boards before the gate, and a concrete custom candidate for BUILD-1.
Still binding: GATE-1 and BUILD-1 decide what real boards get; live keys, real data and production need the owner's explicit approval. Deviations and status: §0.

## Review: NOT in scope
- **Building anything** before GATE-1 passes and BUILD-1 decides which modules stay custom (D1, D7).
- **SMS** (PRD HYGIENE-2), **native apps** (SURFACE-1), **collections/liens**, **full HOA accounting** (PRD non-goals).
- **Bank-feed integration for check deposits**: checks are reconciled from treasurer-confirmed deposits instead (D6 OPS); a bank-feed integration is unnecessary at 2–11 boards.

## Review: What already exists
- No code exists. Reused rather than rebuilt: Supabase Auth (magic links), RLS and generated types; Stripe Connect, Checkout, webhooks and test mode; Vercel Cron; a hosted email provider. Under D7, Stripe Invoicing/Subscriptions may replace notices, reminders, balance-links and matching outright.

## Review: Failure modes
| Path | Realistic failure | Handling | Test | User sees |
|---|---|---|---|---|
| Ledger writes | Browser calls a ledger function directly | Functions in a non-exposed `private` schema; service role only (D6 SEC) | DB integration | Request refused |
| Dues cycle | Cron misses a day / runs twice | Catch-up "due on or before today"; unique charge key; missed-run alert (D6 JOBS) | DB integration + alert | Nothing (correct charge once) |
| ACH payment | Returned after looking paid | Only `succeeded` posts; failed/dispute → reversal + notify (ACH-1) | Headless E2E | Owner + treasurer notified |
| Webhooks | Duplicate / out-of-order delivery | `stripe_events` dedupe; forward-only transitions | Headless E2E | Nothing |
| Pay link | Second payment while one is processing | Pay amount = due − pending; ≤ 0 shows "payment in progress" (D6 PAY) | Headless E2E | Clear message |
| Balance link | Token leaked via logs/Referer | Token exchanged for HttpOnly cookie and removed from the URL; expiry; balance only | Browser E2E | Safe error on expiry; new-link flow |
| Stripe account | `charges_enabled = false` | `sendCycle` refuses | Unit | Operator sees blocked HOA |
| Email | Bounce | Exception + treasurer asked | Integration | Treasurer asked to fix address |
| Billing | HOA's Dwellvia subscription fails | Billing webhook → `hoa_billing` (D6 OPS) | Headless E2E | Operator alert |

Critical gaps (no test AND no handling AND silent): **0**.

## Review: Worktree parallelization strategy
| Step | Modules touched | Depends on |
|---|---|---|
| S1 Schema, RLS, private ledger functions | `supabase/migrations`, `ledger/` | — |
| S2 Stripe ingress + Connect | `stripe-webhooks/`, `connect/` | S1 |
| S3 Owner flows | `balance-links/`, `notices/`, `reminders/`, `matching/` | S1, S2 (skip modules BUILD-1 replaces) |
| S4 Treasurer + operator | `onboarding/`, `access/`, `reports/`, `console/` | S1 |
| S5 Jobs + billing webhook | `scheduler/`, billing route | S1, S2 |

**Parallel lanes:** Lane A: S1 → S2 → S5 (shared `ledger/`, Stripe). Lane B: S4 (after S1). Lane C: S3 (after S2).
**Execution order:** S1 alone. Then Lane A (S2) + Lane B (S4) in parallel. Merge. Then S3 + S5 in parallel.
**Conflict flags:** `ledger/` public API is shared by S2, S3, S5. Freeze its `index.ts` signatures after S1.

## Implementation Tasks
Synthesized from this review's findings. Blocked until GATE-1 + BUILD-1 (D1, D7). Run with Claude Code or Codex; checkbox as you ship.

- [ ] **T-STRIPE (P1, human: ~4h / CC: ~30min)** — Stripe — Test-mode verification before build: ACH dispute/return events after `succeeded`; Phase 0 standard account → Connect migration path; Invoicing/Subscriptions reminders on a connected account
  - Surfaced by: Section 1 finding 4; outside voice #10; D7
  - Files: none (test-mode notes appended to ARCHITECTURE.md §7)
  - Verify: each event sequence observed in the Stripe test-mode dashboard and recorded
- [ ] **T-BUILD1 (P1, human: 1 dues cycle / CC: n/a)** — Product — Run BUILD-1 with three candidates; mark each module keep/replace in §2
  - Surfaced by: R1/D1, R5/D7
  - Files: ARCHITECTURE.md
  - Verify: every module in §2 marked keep/replace with the measured operator minutes per home
- [ ] **T1 (P1, human: ~2d / CC: ~1h)** — DB — Schema, RLS (read-only browser roles, per-role policies), `private` ledger functions, append-only trigger, unique charge key
  - Surfaced by: D4, D6 SEC, D6 JOBS
  - Files: supabase/migrations/* (to be determined)
  - Verify: DB integration suite in §8 passes
- [ ] **T2 (P1, human: ~2d / CC: ~1h)** — Payments — Webhook ingress with dedupe + forward-only state machine; Connect onboarding; billing webhook
  - Surfaced by: ACH-1, Section 1 findings 2–3, D6 OPS
  - Files: src/modules/stripe-webhooks/*, src/modules/connect/* (to be determined)
  - Verify: headless E2E in §8 passes in Stripe test mode
- [ ] **T3 (P2, human: ~2d / CC: ~1h)** — Owner flows — Balance links (cookie exchange, expiry, new-link), pay amount = due − pending, reminders pause rule (only modules BUILD-1 keeps)
  - Surfaced by: D6 PAY, HYGIENE-5
  - Files: src/modules/balance-links/*, notices/*, reminders/* (to be determined)
  - Verify: browser + headless E2E in §8
- [ ] **T4 (P2, human: ~2d / CC: ~1h)** — Treasurer/operator — Onboarding with opening-balance approval, access/handover, reports + export, console with logged reads
  - Surfaced by: D6 SEC, D6 PAY, PRD J1/J5/J6
  - Files: src/modules/onboarding/*, access/*, reports/*, console/* (to be determined)
  - Verify: browser E2E (treasurer journey) in §8
- [ ] **T5 (P2, human: ~1d / CC: ~30min)** — Jobs/ops — Catch-up cron jobs, missed-run alert, reconcile incl. check deposits, alerts + runbooks
  - Surfaced by: D6 JOBS, D6 OPS, §9
  - Files: src/modules/scheduler/* (to be determined)
  - Verify: rerun-twice and skip-a-day tests; alert fires in staging

## Review: Reality rows
```
REALITY: premise-table pass unverified=2 (Stripe dispute or return after a settled payment; Phase 0→Connect OAuth path) ARCHITECTURE.md:196
REALITY: already-done pass no code or git history; only CLAUDE.md, PRD.md CLAUDE.md:1
REALITY: surface-check pass Stripe events checked in Stripe docs; Supabase signInWithOtp/shouldCreateUser and RLS checked in Supabase docs; Stripe Invoicing ACH + reminders checked in Stripe docs ARCHITECTURE.md:9
REALITY: binding-decisions pass PRD decisions (PAY-1, ACH-1, LATE-1, SURFACE-1, BUILD-1, GATE-1) honored; ledger R1–R5 ARCHITECTURE.md:220
REALITY: numbers pass only figure is ~12,000 ledger rows/yr [estimated]; no benchmarks claimed ARCHITECTURE.md:107
REALITY: deferred-asks pass no linked issue; all requested areas (APIs, schema, auth, integrations, tests) covered ARCHITECTURE.md:166
REALITY: pr-count pass no repo; default one PR per wave; 5 steps in the parallelization table PRD.md:96
```
PLAN_REALITY: phase=eng rows=7/7 missing=none unverified=2 verdict=complete

## Review: Unresolved decisions
None. Every question (D1–D7) was answered.

## Review: Completion summary
- Step 0: Scope Challenge — scope accepted as-is (D1 full design, build blocked; D2 original ~12-module arrangement)
- Reality rows: 7/7 applicable rows emitted (`PLAN_REALITY` complete), 2 unverified premises (Stripe post-settlement returns; Phase 0→Connect path) → T-STRIPE
- Architecture Review: 4 issues found (1 → D4; 2 within ACH-1; 1 → T-STRIPE)
- Code Quality Review: 1 issue found (integer cents everywhere)
- Test Review: diagram produced, 14 gaps identified (greenfield; all required by approved decisions)
- Performance Review: 0 issues found
- NOT in scope: written
- What already exists: written
- TODOS.md updates: 0 items proposed to user
- Failure modes: 0 critical gaps flagged
- Unresolved decisions: 0 in this review
- Outside voice: Claude subagent (native fallback; Codex not installed), completed — 13 findings (1 critical, 4 high, 6 medium, 2 low); 12 accepted via D6, 1 via D7
- Parallelization: 3 lanes, 2 parallel / 1 sequential start (S1)
- Lake Score: N/A (no completeness-scored questions)

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | CLEAR | mode: HOLD_SCOPE, 0 critical gaps |
| Outside Review | Claude subagent, native fallback (`/plan-eng-review`; Codex not installed) | Independent 2nd opinion | 2 | completed | Eng phase: 13 findings, all dispositioned (D6, D7) |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | ISSUES OPEN | 19 issues, 0 critical gaps |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | not run | — |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | not run | — |

- **OUTSIDE COVERAGE:** Claude subagent (native fallback), plan-eng-review phase, completed, 13 findings, all accepted. Codex: not installed, no external-model coverage.
- **VERDICT:** CEO CLEARED. Eng review ISSUES OPEN means mapped work, not open decisions: 19 findings (4 architecture, 1 code quality, 14 planned tests) are designed in, with 0 critical gaps. Build stays blocked by GATE-1 + BUILD-1 (D1, D7). eng review required again on the BUILD-1 result before building.

NO UNRESOLVED DECISIONS
