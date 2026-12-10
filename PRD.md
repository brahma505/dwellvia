# PRD: Dwellvia — Done-for-You Treasurer for Self-Managed HOAs

Status: REVIEWED (/plan-ceo-review, HOLD SCOPE, 2026-12-09)
Date: 2026-12-09
Problem source: `~/.gstack/projects/Dwellvia/user-unknown-memo-20261209-202327.md` (APPROVED 2026-12-09; its KILL/CONTINUE gate is tightened here by GATE-1)

---

## 1. Summary

Dwellvia takes dues work off the volunteer treasurer of a self-managed US HOA (homeowners association). Dwellvia sends dues notices and payment links, chases late payers, reconciles payments and answers owners' balance questions. **The HOA keeps its own money in its own accounts at all times.** Price: **$4 per home per month**.

| Phase | What | Starts | Gate to start |
|---|---|---|---|
| **Pre-pitch** | Legal check and service agreement (LEGAL-1) | Now | None |
| **Phase 0: Concierge** | The service, delivered by hand with existing tools; no code | After pre-pitch | Q1, Q2, Q4 answered; agreement template ready |
| **Phase 1: MVP** | Tools that cut operator minutes per home; existing software first, custom only for gaps (BUILD-1) | After the gate passes | **GATE-1** below |

**GATE-1 (KILL/CONTINUE), deadline 2027-03-31:** ≥2 HOA boards, at ≥$3/home/month, that have either **paid ≥2 months net of refunds** or **completed one full dues cycle** with Dwellvia. The pipeline is 11 boards: the founder's own HOA plus 10 other self-managed HOAs. If the gate fails, Phase 1 is not built.

## 2. Problem

- About 373,000 US community associations; CAI (Community Associations Institute) estimates 30–40% are self-managed, roughly 110,000–150,000 [estimated: older CAI estimate, not confirmed in the 2025 report].
- In a self-managed HOA, a volunteer treasurer does the dues work unpaid: notices, collecting checks and Venmo, deposits, reconciliation, chasing late payers, answering "what do I owe?".
- Existing software (PayHOA, Easy HOA, HOA Start, HOA Express, Vinteum) costs about $1–2 per home per month [source: vendor pricing pages, Dec 2026] but **still needs the volunteer to run it**. The pain is the hours, and the records lost when the treasurer changes.
- **Evidence status: unvalidated.** Desk research only; no board has paid yet.

## 3. Target users

| Role | Who | What they want | Pays? |
|---|---|---|---|
| **Treasurer** (primary) | Volunteer board officer, HOA of 50–300 homes | Stop doing dues work; stay in control; not be blamed for errors | Approves spend |
| **Board** (buyer) | 3–7 volunteer directors | Dues collected on time, clean records, low cost, no liability | Yes, from the HOA budget |
| **Owner** (end user) | Homeowner who owes dues | Pay easily, know their balance, not be harassed | No |
| **Operator** (internal) | The founder in Phase 0; later Dwellvia staff | Run many HOAs with few minutes per home | n/a |

**Best-fit prospects (GATE-1, HYGIENE-3):** bill dues monthly or quarterly (so a cycle falls before 2027-03-31), have room in this year's budget or a budget vote coming soon, and have a low share of owners paying by check.

## 4. User journeys

### J0. Pre-pitch (LEGAL-1)
1. Confirm the founder's state rules on who may collect HOA dues, send delinquency notices and charge late fees (Q1).
2. Confirm whether a community-association-manager or collection-agency license or bond is required (Q2).
3. Get insurance quotes (errors and omissions, crime/fidelity) (Q4).
4. Prepare a service-agreement template: the board's authority to delegate, the scope of work, no custody of funds, liability limits, data handling, and exit terms.
5. If a license is required and not obtainable in time, stop and revisit the memo before pitching.

### J1. Board signs up (sales to onboarding)
1. The board hears the offer; the treasurer asks questions. Discovery records: billing frequency, budget timing, check-payer share, treasurer hours per cycle.
2. The board votes (often at a monthly meeting; expect a 2–6 week sales cycle).
3. The board signs the service agreement and pays the first month (refundable).
4. Onboarding: the treasurer shares the owner roster, dues amounts and schedule, current balances and the board's **written late-fee and collection policy**. No written policy means no late fees (LATE-1).
5. Payments setup (PAY-1, PAY-1b): **Phase 0**: the HOA opens its own standard Stripe account and adds the operator as a team member. **Phase 1**: the HOA's account is connected through Stripe Connect (direct charges; the HOA is the merchant of record). In both, payouts go to the HOA's bank.
6. The operator verifies the starting balances with the treasurer, and the treasurer signs off before any notice is sent.

### J2. Dues cycle (the core loop)
1. The operator sends each owner a notice by email (Phase 0: email only, HYGIENE-2) with their amount, due date and a personal payment link on the HOA's Stripe account.
2. The owner pays by bank transfer (ACH) or card; the money lands in the HOA's own account.
3. The payment is matched to the owner. Card payments show as paid; ACH payments show as **pending until they settle** (ACH-1).
4. If a payment is returned or fails, the ledger reverses it, and the owner and treasurer are notified; reminders resume (ACH-1). Phase 0 does this through the **daily Stripe check** (HYGIENE-1); Phase 1 automates it.
5. Owners who pay by check: the treasurer reports the check; the operator records it.

### J3. Late payer
1. After the due date, a reminder sequence runs (for example, +3, +10, +20 days). Reminders pause while an owner has a pending payment (ACH-1).
2. Late fees are applied only exactly as the board's written policy states: amount, grace period, notice wording (LATE-1).
3. Accounts still unpaid after the sequence go back to the board with a summary. Dwellvia does not do collections, liens or legal action.

### J4. Owner asks "what do I owe?"
1. The owner replies to a notice or opens a balance link (Phase 1, F7).
2. The operator answers from the ledger within 1 business day.
3. Disputes ("I already paid") go to the treasurer with the evidence.

### J5. Monthly report to the board
1. The operator sends a one-page report: collected (settled), pending, outstanding, late list, returned payments, exceptions.
2. The treasurer can export the ledger (CSV) for the HOA's accountant or annual audit.

### J6. Treasurer changes (turnover)
1. The board names a new treasurer.
2. Following the handover checklist (HYGIENE-4), access moves to the new treasurer and is removed from the old one; the full history stays with the HOA.

### J7. Board cancels
1. The board gives notice under the agreement; Dwellvia sends the final ledger export and hands all data back.
2. The operator's Stripe team access is removed; the HOA keeps its account and money.

## 5. MVP features

### Phase 0: Concierge (by hand; no code)
- **Ledger:** owner roster and ledger in a spreadsheet with payment states pending / settled / returned. Shared only with the treasurer and operator; J6 handover checklist (HYGIENE-4).
- **Payments:** payment links created by the operator on the HOA's own standard Stripe account via team access (PAY-1b).
- **Daily Stripe check (HYGIENE-1):** every business day, check each HOA's Stripe dashboard for settled, returned and disputed payments; update the ledger and notify owners and the treasurer the same day.
- **Notices and reminders by email only (HYGIENE-2):** drafted with AI help, checked by the operator.
- **Monthly one-page board report.**
- **Time log:** operator minutes per HOA per month (input to the margin metric).

### Phase 1: MVP (only after GATE-1)
**Step 1, build vs. buy (BUILD-1, extended by ARCHITECTURE.md D7):** run one dues cycle on an existing HOA tool (e.g. PayHOA or Easy HOA, paid by Dwellvia) **and** test Stripe Invoicing/Subscriptions on the HOA's connected account; measure operator minutes per home. Build custom only for the capabilities below that existing tools can't deliver within the 2.4 min/home target. `/plan-eng-review` reviews the result before any build.

| # | Capability | Journeys | Why it's in the MVP |
|---|---|---|---|
| F1 | HOA onboarding: roster import (CSV), dues schedule, opening balances, the board's written late-fee policy | J1 | Every board needs it; error-prone by hand (LATE-1) |
| F2 | Connect the HOA's own Stripe account (Connect, direct charges; HOA = merchant of record) | J1, J2, J7 | Money never touches Dwellvia (PAY-1) |
| F3 | Owner ledger: charges, payments (pending / settled / returned), credits, history | J2–J7 | The source of truth (ACH-1) |
| F4 | Notices with per-owner payment links | J2 | The core loop |
| F5 | Automatic payment matching, plus manual entry for checks | J2 | The biggest operator time cost |
| F6 | Reminder sequences for late payers; paused while a payment is pending | J3 | Second-biggest time cost |
| F7 | Owner balance link: no login, no install; expires; shows only the balance, not name or address (HYGIENE-5) | J4 | Removes most "what do I owe?" questions |
| F8 | Board report and CSV ledger export | J5, J7 | Trust, audit and exit |
| F9 | Treasurer access and handover between board members | J6 | Turnover is a named pain |
| F10 | Operator console: all HOAs, exceptions queue, time tracking | all | Gross margin depends on it |

**Delivery surface (SURFACE-1):** one responsive web app. Owners use links with no login and no install; the treasurer and operator log in. Notifications go by email (SMS only after carrier registration and opt-in records; revisit in Phase 1).

## 6. Non-goals (not in Phase 0 or Phase 1)
- **Gate, visitor, guard, package or security features** (the MyGate core). No clear US buyer.
- **Holding, pooling or moving HOA funds.** Dwellvia never takes custody of HOA money.
- **Collections, liens, foreclosure or legal notices.** These go back to the board and its attorney.
- **Full HOA accounting** (budgets, reserves, taxes, vendor payments). Dwellvia exports the dues ledger.
- **Violations, architectural requests, amenity booking, announcements, community forum.**
- **Management-company or apartment-landlord customers.**
- **Self-serve software tier** competing with PayHOA at about $1/home.
- **Native iOS or Android apps** (SURFACE-1).
- **SMS in Phase 0** (HYGIENE-2).
- **Check lockbox or remote deposit.** The treasurer keeps depositing checks; the check-payer share is measured in discovery (HYGIENE-3).

## 7. Monetization
- **Price:** $4 per home per month, billed monthly to the HOA under the service agreement, first month refundable. Example: a 120-home HOA pays $480/month ($5,760/year).
- **What it replaces:** volunteer hours plus a software subscription of about $1–2/home.
- **Payment processing fees:** Stripe fees come out of the HOA's own account. Whether owners pay a card convenience fee is the HOA's choice under its documents and state law (Q3).
- **Unit economics target:** gross margin ≥60%, so operator cost ≤$1.60/home/month. At an assumed $40/hour operator cost, that is **≤2.4 operator minutes per home per month** [estimated]. If Phase 1 runs on existing HOA software (BUILD-1), its cost (about $1–2/home) counts against this margin.
- **Not in the MVP:** transaction fees on owner payments, or revenue from interest on HOA funds.

## 8. Success metrics

| Metric | Phase 0 target | Phase 1 target | Source |
|---|---|---|---|
| **Paying boards (GATE-1)** | ≥2 of 11 boards paid ≥2 months net of refunds, or completed one full cycle, at ≥$3/home, by 2027-03-31 | ≥10 boards within 6 months of Phase 1 launch | Billing |
| Homes under service | — | ≥1,000 | Roster |
| Treasurer hours on dues | ≥70% lower than their stated baseline (adjusted for check-payer share) | Same | Treasurer survey after each cycle |
| Owners paid by due date + 15 days | Measure baseline | ≥90% | Ledger |
| Operator minutes per home per month | Measure | ≤2.4 | Time log / console |
| Returned payments caught same day | 100% | 100% | Daily check / alerts |
| Ledger errors reported by treasurer | 0 unresolved after 5 business days | Same | Exceptions log |
| Board churn | — | 0 boards lost in the first 6 months | Billing |

## 9. Open questions (owners and deadlines)
- **Q1. State rules** on who may collect HOA dues, send delinquency notices and charge late fees [founder; **blocker before first pitch**, LEGAL-1].
- **Q2. Licensing or bond** (community association manager, collection agency) [founder with an HOA attorney; **blocker before first pitch**, LEGAL-1].
- **Q3. Card convenience fees:** allowed and wanted? [each board, under its documents].
- **Q4. Insurance** (errors and omissions, crime/fidelity) [founder; **blocker before first pitch**, LEGAL-1].

---

## Review: What already exists
- No code. The project folder holds only `CLAUDE.md` and this PRD.
- Reused: existing tools for all of Phase 0 (the HOA's own Stripe account, a spreadsheet, email); existing HOA software is evaluated first for Phase 1 (BUILD-1).

## Review: NOT in scope
- Everything in §6 Non-goals (each with its reason there).
- **Deferred:** nothing. **Rejected during review:** Stripe Connect in Phase 0 (D6: needs code and platform liability), a default late-fee rule (D4: may break state caps), native apps (D5), the original refundable-first-month gate (D8).

## Review: Dream state delta
```
  CURRENT STATE                 THIS PLAN                          12-MONTH IDEAL
  Idea + 2 memos;     --->      Legal-cleared offer; by-hand  --->  ≥10 paying boards, ≥1,000 homes,
  no customer, no code          service for ≤11 boards; gated       ≤2.4 operator min/home, ≥60% margin,
                                software decision on evidence      tooling only where existing apps fall short
```
This plan moves straight toward the ideal: every Phase 0 step produces the evidence that decides Phase 1.

## Review: Diagrams

**1. System (Phase 0 → Phase 1)**
```
 PHASE 0 (by hand)                              PHASE 1 (after GATE-1, BUILD-1)
 Treasurer ─roster/policy─► Operator            Treasurer ─► Web app (F1,F8,F9)
                             │ daily Stripe      Owner ─► pay/balance links (F4,F7)
      spreadsheet ledger ◄───┤ check (HYG-1)              │
                             │                  ┌──── Dwellvia (or existing HOA tool) ────┐
 Owner ◄── email notices ────┘                  │ Ledger F3 · Matching F5 · Reminders F6  │
   └─pays─► HOA's own Stripe acct ─► HOA bank   │ Operator console F10                    │
            (operator = team member)            └───────┬─────────────────────┬───────────┘
                                                Stripe Connect (HOA =      Email provider
                                                merchant of record) ─► HOA bank
```

**2. Payment state machine (ACH-1)**
```
 [due] ──owner pays card──► [settled] ──chargeback──► [reversed] ──► reminders resume
   │                            ▲
   └──owner pays ACH──► [pending] ──settles──┘
                            │  (reminders paused)
                            └──returned/failed──► [reversed] ──► notify owner + treasurer, reminders resume
 Invalid: pending→due without a returned/failed event; settled→pending. Prevented: Phase 0 by the
 daily check procedure (only Stripe's status changes state); Phase 1 by accepting state changes
 only from Stripe events.
```

**3. Data flow with shadow paths (notice → payment → ledger)**
```
 ROSTER ─► VALIDATE ─────────► NOTICE ─────────► PAYMENT ─────────► LEDGER ─────────► REPORT
   │ missing email →             │ bounce →          │ unmatched →        │ duplicate →
   │ treasurer fixes before      │ exceptions queue,  │ exceptions queue,   │ credit balance;
   │ sending (J1.6)              │ treasurer told     │ no reminders until  │ refund only in the
   │ empty roster → no send      │                    │ matched             │ HOA's own Stripe
```

**4. Rollout and rollback (Phase 1)**
```
 one pilot HOA (spreadsheet kept in parallel) ─► compare ledgers for one cycle ─► remaining HOAs
 Rollback: "pause all sends" switch per HOA ─► operator returns to the Phase 0 spreadsheet + daily check
```

## Review: Error & Rescue Registry (capability level; implementation owner must prove)

| Capability | What can go wrong | Rescue | User sees | Owner |
|---|---|---|---|---|
| Notices (F4) | Wrong amount from bad opening balance | Treasurer signs off on balances before the first send (J1.6) | Correct notice | Operator |
| Notices (F4) | Email bounce / wrong address | Bounce → exceptions queue → treasurer confirms address | Treasurer asked to fix | Operator |
| Payments (F2) | ACH returned days later | ACH-1 pending state; daily check (Phase 0) / Stripe events (Phase 1); reverse + notify | Owner and treasurer notified same day | Operator / Phase 1 eng |
| Payments (F2) | Card chargeback | Ledger reverses; HOA bears the dispute in its own Stripe account | Treasurer notified | Operator |
| Matching (F5) | Payment can't be matched | Exceptions queue; no reminders until matched | No wrong reminder | Operator |
| Reminders (F6) | Reminder sent after payment (race) | Paused while pending; send job must never resend (no double sends) | No duplicate reminder | Phase 1 eng |
| Late fees (F1/F6) | Fee not allowed by state or documents | Only the board's written policy is applied (LATE-1); legal check first (LEGAL-1) | Correct fee or none | Founder |
| Export (F8) | Export doesn't match bank deposits | Monthly reconciliation in the board report | Exceptions listed | Operator |
| Data (Phase 0) | Spreadsheet shared too widely / old treasurer keeps access | Treasurer + operator only; J6 handover checklist (HYGIENE-4) | — | Operator |

## Review: Failure Modes Registry

| Capability | Failure mode | Rescued? | Test? | User sees? | Logged? |
|---|---|---|---|---|---|
| Payments | ACH return | Y (ACH-1, HYGIENE-1) | Phase 1: E2E in Stripe test mode | Notified | Ledger history |
| Payments | Chargeback | Y | Phase 1: E2E in test mode | Notified | Ledger history |
| Notices | Bounce | Y | Phase 1: integration | Treasurer asked | Exceptions log |
| Matching | Unmatched payment | Y | Phase 1: unit + E2E | No wrong reminder | Exceptions log |
| Reminders | Duplicate / racing send | Y | Phase 1: integration (rerun the job) | No duplicate | Send log |
| Late fees | Policy not followed | Y (LATE-1) | Phase 1: unit per policy | Correct fee | Ledger history |
| Balance link | Forwarded link exposes data | Y (expiry, balance only) | Phase 1: security test | Balance only | Access log |
| Legal | Unlicensed activity | Y (LEGAL-1 blocker) | n/a: attorney sign-off | — | Decision ledger |

CRITICAL GAPS: **0**. Phase 1 test coverage is required by `CLAUDE.md` (E2E for critical journeys; Stripe test accounts for payment flows) and is verified in `/plan-eng-review`.

## Review: Observability (launch scope for Phase 1)
- **Alerts:** failed Stripe event delivery; email bounces; returned payments; unmatched payments older than 2 days.
- **Dashboard:** the §8 metrics.
- **Runbook:** one page per alert (who acts, within what time, how to tell the treasurer).
- **Phase 0 equivalent:** the daily Stripe check, the exceptions tab in the spreadsheet, and the time log.

## Review: Reality rows
```
REALITY: premise-table pass unverified=3 (market size, operator cost, competitor prices from web sources) PRD.md:23
REALITY: already-done pass no code or git history; project holds only CLAUDE.md CLAUDE.md:1
REALITY: surface-check pass no CLI commands or HTTP routes named; Stripe Connect direct charges checked against Stripe docs PRD.md:101
REALITY: binding-decisions pass gstack-decision-search returned none; decision ledger is the binding record PRD.md:331
REALITY: numbers pass prices, targets and gate values tagged or defined by approved decisions PRD.md:129
REALITY: deferred-asks pass no linked issue PRD.md:1
REALITY: pr-count pass no repo or PR yet; Phase 1 PR plan belongs to /plan-eng-review PRD.md:17
```
PLAN_REALITY: phase=ceo rows=7/7 missing=none unverified=3 verdict=complete


## Implementation Tasks
Synthesized from this review's findings. Strategy-only depth: next actions and owners, not code contracts.

- [ ] **T1 (P1, human: ~1 week / CC: ~2h prep)** — Legal — Answer Q1, Q2, Q4 with an HOA attorney; draft the service-agreement template
  - Surfaced by: Outside voice #1, #8 → LEGAL-1
  - Files: to be determined (agreement document)
  - Verify: written attorney answer on licensing for the founder's state; signed-off template
- [ ] **T2 (P1, human: ~2h / CC: ~15min)** — Sales — Update the one-page offer and discovery script: GATE-1 terms, billing frequency, budget timing, check-payer share, no custody of funds
  - Surfaced by: Outside voice #4, #5, #7 → GATE-1, HYGIENE-3
  - Files: to be determined (offer document)
  - Verify: script asks all four qualification questions; offer matches §7 pricing
- [ ] **T3 (P1, human: ~3h / CC: ~20min)** — Ops — Build the Phase 0 kit: ledger spreadsheet (pending/settled/returned), access rules, J6 handover checklist, daily Stripe check procedure, time log
  - Surfaced by: Section 2 ACH gap, Outside voice #3, #12 → ACH-1, HYGIENE-1, HYGIENE-4
  - Files: to be determined (spreadsheet template)
  - Verify: dry run with fake data, including one returned ACH payment, ends with the right ledger state and both notifications drafted
- [ ] **T4 (P1, human: ~2h / CC: ~15min)** — Payments — Rehearse PAY-1b in Stripe test mode: a test standard account, operator added as team member, payment link, simulated ACH return
  - Surfaced by: Outside voice #2 → PAY-1b
  - Files: none
  - Verify: the operator can create links but money settles only to the test account's bank; the return shows on the dashboard
- [ ] **T5 (P2, after GATE-1)** — Product — Build-vs-buy cycle on an existing HOA tool; measure operator minutes per home
  - Surfaced by: Outside voice #6 → BUILD-1
  - Files: none
  - Verify: minutes per home measured over one full cycle, compared with 2.4
- [ ] **T6 (P2, after T5)** — Engineering — Run `/plan-eng-review` on the Phase 1 build list
  - Surfaced by: Section 6 tests, Section 8 observability
  - Files: PRD.md
  - Verify: Eng Review CLEAR in the review dashboard

_No new tasks from Section 5 (Code quality), Section 7 (Performance), Section 9 (Deploy), Section 10 (Future)._ Their requirements are recorded above for Phase 1.

## Completion Summary
```
  +====================================================================+
  |            MEGA PLAN REVIEW — COMPLETION SUMMARY                   |
  +====================================================================+
  | Mode selected        | HOLD SCOPE                                  |
  | System Audit         | Greenfield: no code, no git; 2 memos        |
  | Step 0               | HOLD SCOPE; SCOPE-1 gated PRD               |
  | Section 1  (Arch)    | 2 issues found (ledger SPOF, pause switch)  |
  | Section 2  (Errors)  | 9 error paths mapped, 1 CRITICAL GAP fixed  |
  | Section 3  (Security)| 5 issues found, 2 High severity             |
  | Section 4  (Data/UX) | 5 edge cases mapped, 0 unhandled            |
  | Section 5  (Quality) | 1 issue found (console scope creep)         |
  | Section 6  (Tests)   | Diagram produced, 0 gaps (E2E required)     |
  | Section 7  (Perf)    | 1 issue found (no double sends)             |
  | Section 8  (Observ)  | 4 gaps found, all now launch scope          |
  | Section 9  (Deploy)  | 2 risks flagged (pilot-first, pause switch) |
  | Section 10 (Future)  | Reversibility: 4/5, debt items: 1           |
  | Section 11 (Design)  | 1 issue (surface) → SURFACE-1               |
  +--------------------------------------------------------------------+
  | NOT in scope         | written (14 items)                          |
  | What already exists  | written                                     |
  | Dream state delta    | written                                     |
  | Error/rescue registry| 9 rows, 0 CRITICAL GAPS                     |
  | Failure modes        | 8 total, 0 CRITICAL GAPS                    |
  | TODOS.md updates     | 0 items proposed                            |
  | Scope proposals      | 0 proposed, 0 accepted (HOLD SCOPE)         |
  | CEO plan             | skipped by mode                             |
  | Outside voice        | Claude subagent (native fallback; Codex not installed): completed, 12 findings |
  | Lake Score           | N/A (no coverage-scored questions)          |
  | Diagrams produced    | 4 (system, state machine, data flow, rollout/rollback) |
  | Stale diagrams found | 0                                           |
  | Unresolved decisions | 0                                           |
  | Reality rows         | 7/7 rows, 3 unverified                      |
  +====================================================================+
```

### Unresolved Decisions
None. Every question was answered.

---

## Decision ledger

| ID and owner | Contract and evidence | Current | Proposed | Status | Exact approval and scope |
|---|---|---|---|---|---|
| SCOPE-1 (Step 0A) | Memo 20261209-202327: "build no software until at least one board has paid" | Gated PRD: Phase 0 concierge now; Phase 1 after the gate | — | approved | D1: "A: Gated PRD (recommended)" |
| MODE (Step 0E) | Admin choice | HOLD SCOPE | — | approved | "HOLD SCOPE (recommended)" |
| PAY-1 (Section 3) | Memo: funds go to the HOA's own account; Stripe docs: direct charges make the connected account the merchant of record | HOA-owned Stripe account; Connect + direct charges in Phase 1 | — | approved | D2: "A: HOA-owned Stripe (recommended)"; Phase 0 part replaced by PAY-1b |
| PAY-1b (Outside voice #2) | Connect needs code and platform liability | Phase 0: HOA's own standard Stripe account, operator as team member; Connect only in Phase 1 | — | approved | D6: "A: Team access now (recommended)"; scope: Phase 0 payments, J1.5, J7.2 |
| ACH-1 (Section 2) | ACH can be returned days later | Pending until settled; returns reverse + notify; reminders paused while pending | — | approved | D3: "A: Pending until settled (recommended)"; scope: J2, J3, J5, F3, F5, F6 |
| LATE-1 (Section 4) | State law + governing documents | Fees only per the board's written policy; none without one | — | approved | D4: "A: Board's written policy (recommended)"; scope: J1, J3, F1, F6 |
| SURFACE-1 (Section 11) | Owners pay by link | One responsive web app; links for owners | — | approved | D5: "A: Responsive web (recommended)" |
| LEGAL-1 (Outside voice #1, #8) | Licensing could block the business | Q1, Q2, Q4 + service agreement are blockers before the first pitch | — | approved | D7: "A: Blocker before pitch (recommended)"; scope: J0, J1.3, §9 |
| GATE-1 (Outside voice #4, #5, #10) | Refundable month proves little; annual billers may have no cycle | ≥2 boards paid ≥2 months net of refunds or completed one cycle, ≥$3/home, by 2027-03-31; prospects qualified on billing frequency and budget | — | approved | D8: "A: Stricter gate (recommended)"; updates memo KILL/CONTINUE |
| BUILD-1 (Outside voice #6) | F1–F10 assumed custom | Compare existing HOA software first; build only gaps | — | approved | D9: "A: Compare first (recommended)"; scope: Phase 1 step 1 |
| HYGIENE-1 (Outside voice #3) | ACH-1 by hand | Daily Stripe check procedure in Phase 0 | — | approved | D10: "Daily ACH check (Phase 0)" |
| HYGIENE-2 (Outside voice #9) | SMS needs carrier registration + TCPA opt-in | Email only in Phase 0 | — | approved | D10: "Email only in Phase 0" |
| HYGIENE-3 (Outside voice #7) | Check payers cap the savings | Record check-payer share in discovery | — | approved | D10: "Measure check payers" |
| HYGIENE-4/5 (Outside voice #11, #12) | Data exposure | Phase 0 sheet: treasurer + operator only, handover checklist; F7 links expire and show balance only | — | approved | D10: "Lock down data" |

Approval readiness: PASS — rows SCOPE-1, PAY-1, PAY-1b, ACH-1, LATE-1, SURFACE-1, LEGAL-1, GATE-1, BUILD-1, HYGIENE-1..5 each cite the user's answer to D1–D10.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 | clean | 10 decisions resolved; 1 critical gap fixed (ACH returns) |
| Outside Review | Claude subagent (native fallback; Codex not installed) | Independent 2nd opinion | 1 | completed | 12 findings (1 critical, 4 high, 4 medium, 3 low); all resolved via D6–D10 |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 0 | not run | — |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | not run | — |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | not run | — |

- **OUTSIDE COVERAGE:** Claude subagent, plan-review phase, completed; 12 findings, all dispositioned (accepted via D6–D10). Codex: not installed.
- **VERDICT:** CEO CLEARED for Phase 0 (no code). Eng review required before any Phase 1 build.

NO UNRESOLVED DECISIONS
