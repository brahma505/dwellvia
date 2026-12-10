# Dwellvia web app (test-mode MVP)

HOA dues collection: treasurers import a roster, set dues and read a monthly report; owners pay from an emailed link with no account. Design and decisions: [`../ARCHITECTURE.md`](../ARCHITECTURE.md) (§0 for what is built); product: [`../PRD.md`](../PRD.md).

**Test mode only.** Stripe test keys only (the server refuses a live key), no real HOA data, no production deploy without the owner's approval (ARCHITECTURE R6).

## Run it locally

Needs Node 24+ and Docker Desktop (running).

```bash
npm install
npx supabase start      # local Postgres, Auth and test inbox in Docker; applies supabase/migrations
npm run env:local       # writes .env.local from `supabase status` (ports change: rerun after every start)
npm run db:seed         # demo operator, Cedar Hollow HOA and its treasurer
npm run dev             # http://localhost:3000
```

Sign in at `/login` as `treasurer@cedarhollow.test` (treasurer) or `operator@dwellvia.test` (operator, can add HOAs). There are no passwords: the sign-in link arrives in the **local test inbox**, at the `MAILPIT_URL` in `.env.local`. Nothing leaves your machine.

Try the main journey:
1. As the treasurer: **Import** `demo/cedar-hollow-roster.csv`, approve the opening balances, set the dues schedule (first due date today), then **Run today's dues job now** on the overview.
2. Each owner gets a dues email in the test inbox. Open the link: no sign-in. **Pay** goes to the built-in **test checkout** (no Stripe key set): pay by card (succeeds now) or from a bank account (clears later; use **Bank clears it** / **Bank returns it** to play the bank).
3. Back as the treasurer: **Homes** (balances, record a check, email balance links), **Reports** (monthly report, confirm check deposits, CSV export), **Members** (invite board members, hand over the treasurer role), **Settings** (late-fee policy, Stripe).

### Stripe test mode (optional)

Without `STRIPE_SECRET_KEY` the app uses its built-in test checkout. To use Stripe's own test mode instead, add to `.env.local` (kept when `env:local` reruns):

```bash
STRIPE_SECRET_KEY=sk_test_...        # test key only
STRIPE_WEBHOOK_SECRET=whsec_...      # from: stripe listen --forward-connect-to localhost:3000/api/stripe/webhook
```

Then connect the HOA's Stripe account from **Settings**. The Stripe flows have not yet been run end to end in test mode (ARCHITECTURE §0).

## Tests

```bash
npm test             # unit: roster parsing, dues cycles, late fees, report math, CSV safety, money
npm run test:db      # database security against the local stack: RLS, write/function lockdown, append-only ledger, one charge per cycle, forward-only payments
npm run test:e2e     # Playwright journeys in a real browser (starts `npm run dev` if it isn't running)
npx tsc --noEmit     # types
npm run lint
```

The database and browser tests need the local stack running and `.env.local` written. They create their own HOAs and `.test` users each run.

## Other commands

| Command | What it does |
|---|---|
| `npm run db:types` | Regenerates `src/lib/database.types.ts` after a migration |
| `npx supabase stop` | Stops the local stack (data is kept) |
| `GET /api/cron/daily` | The daily dues job. Needs `CRON_SECRET` (16+ characters) in the environment and `Authorization: Bearer $CRON_SECRET` |

## Layout

- `src/modules/`: server modules (`access`, `onboarding`, `ledger`, `payments`, `balance-links`, `scheduler`, `reports`). Pages read through them or directly, but only `ledger` writes money (enforced in the database).
- `src/app/`: pages and server actions. `hoa/[hoaId]/*` for treasurers and board members, `b/*` for owners, `api/*` for the Stripe webhook, the daily job and the CSV export.
- `supabase/migrations/`: schema, row-level security, and the `ledger` functions (callable only by the server).
- `tests/db/`, `tests/e2e/`: database and browser tests. Unit tests sit next to their modules.
