# Dwellvia

A done-for-you treasurer for self-managed HOAs. Volunteer treasurers import their owner roster, and Dwellvia posts dues, emails each owner a link to see and pay their balance (card or bank account, no account needed), applies late fees only as the board's written policy says, and produces the monthly report for the board. Money goes straight to each HOA's own Stripe account; Dwellvia never holds it.

## Status

- **Product and architecture:** reviewed. See [`PRD.md`](PRD.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md).
- **Test-mode MVP: built and tested** in [`web/`](web/). Stripe **test mode only**, demo data only, not deployed. Real HOAs, live payments and production stay blocked until GATE-1 passes (two boards paying) and the build-vs-buy comparison is done (ARCHITECTURE §0 and decision R6).
- **Not built yet:** Dwellvia's own billing, reminders after the first dues notice, daily Stripe reconciliation, refunds, email bounce handling, alerts (full list: ARCHITECTURE §0).

## Quick start

Needs Node 24+ and Docker Desktop (running).

```bash
cd web
npm install
npx supabase start && npm run env:local   # local database, auth and test inbox
npm run db:seed                           # demo HOA "Cedar Hollow" and its treasurer
npm run dev                               # http://localhost:3000
```

Sign in at http://localhost:3000/login as `treasurer@cedarhollow.test`. The sign-in link arrives in the local test inbox (the `MAILPIT_URL` in `web/.env.local`); no email leaves your machine. The full walkthrough, Stripe test mode and test commands are in [`web/README.md`](web/README.md).

## What's where

| Path | What it is |
|---|---|
| [`PRD.md`](PRD.md) | Product requirements: users, journeys (J0–J7), features (F1–F10), binding decisions, success metrics |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Stack, modules, data model, payment state machine, security, testing strategy, decision ledger; §0 is the build status |
| [`web/`](web/) | The app: Next.js + Supabase + Stripe Connect, with unit, database-security and browser tests |
| [`design/`](design/) | Design system (tokens, components, screen designs in `design/project/`) and the logo (`design/logo/`, Overpass font licence included) |
| [`CLAUDE.md`](CLAUDE.md) | Engineering rules for this project: quality gates, safety (no production data or deploys without approval) |

## Ground rules

- Never commit secrets. Keys live in `web/.env.local`, which is git-ignored and written by `npm run env:local`.
- Stripe **test** keys only in this build; the server refuses a live key.
- No real HOA data and no production deploy without the owner's explicit approval.
