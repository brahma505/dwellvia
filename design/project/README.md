# Dwellvia

Dwellvia collects HOA dues for self-managed associations: the volunteer treasurer hands over the chasing, owners pay from an email link, and the board sees where the money is. This design system covers the responsive web app (PRD SURFACE-1) and its emails.

Design status: **design only**. Nothing is built until GATE-1 and BUILD-1 pass (PRD.md, ARCHITECTURE.md D1, D7). If BUILD-1 picks Stripe Invoicing for owner payments, the owner screens become the brief for customizing Stripe's hosted pages, not pages Dwellvia builds itself.

## Who reads these screens

| Reader | Where | What they need |
|---|---|---|
| Owner | Phone, from a dues email, no account | What do I owe, and pay it. Trust that it's really the HOA. |
| Treasurer | Laptop or phone, volunteer, often older | Is the money in? What do I have to do? |
| Board member | Laptop, a few times a year | The same overview, read-only. |
| Operator | Dwellvia staff, desktop, all day | Every exception across HOAs, fast. |

## The idea: the neighborhood's own signs

Every US homeowner already reads street signs: **green** guides, **yellow** warns, **red** stops. Dwellvia borrows that public language so nobody has to learn ours.

- The **balance plate** (SignPlate) is a street-name sign: white figures on `sign` green inside a white keyline. It's the one bold thing on any screen.
- **Yellow** (`caution`) appears only as the hatch for money that is clearing. That's an ACH bank payment, which takes about 4 business days.
- **Red** (`stop`) appears only for problems: overdue, returned, or an error that blocks the next step. A to-do is not a problem and stays neutral.
- The type is **Overpass**, an open-source face derived from Highway Gothic, the lettering on US road signs.

## Content fundamentals

Voice: a careful neighbor who keeps good books. Plain, calm, specific. Sentence case everywhere, no exclamation marks, no all-caps labels.

- **Money states have six names, always the same:** Paid, Clearing, Due, Overdue, Returned, Credit. Never "pending", "processing" or "failed" in anything a person reads.
- **Amounts are exact:** "$185.00", never "$185" or "about $200". A pay button carries its amount: "Pay $185.00".
- **Name things the HOA's way:** "First-quarter dues", "Lot 14", "late fee (policy of March 2025)". Never internal names such as `payment_reversal` or `cycle_key`.
- **An action keeps its name:** "Send January notices" leads to "January notices sent to 48 homes".
- **Errors say what happened and how to fix it,** without apologising: "Opening balance "1,2O0" has a letter O. Use digits only, like 1200."
- **Owners never see their name or street address** on the balance page, only the HOA and lot (HYGIENE-5). Every owner page and email says "We'll never ask for your bank login or card number by email."

## Visual foundations

- **Colour:** paper (`paper`) ground; white (`surface`) for things you read closely (statements, tables); `ink` text; one green for action and paid. Contrast is checked in each token's note. Text is at least 4.5:1, and marks and control borders at least 3:1.
- **Money states are shapes, not only colours:**

| State | Mark | Bar segment |
|---|---|---|
| Paid | solid green dot | solid green |
| Clearing | hatched yellow dot | hatched |
| Due | thin ring | empty |
| Overdue | heavy red ring | (inside "still due") |
| Returned | red dot with a slash | (re-added to "still due") |
| Credit | green ring with tint | n/a |

- **Type:** one family, Overpass. Body is 17px/26px, because owners read on phones and many treasurers are older. Nothing is smaller than 15px. Figures are tabular wherever money lines up. The scale is in Typography.
- **Spacing:** a 4px base: `space-1` 4 through `space-8` 64. Desktop pages use `space-6` margins; phones `space-4`.
- **Radius has a hierarchy:** `radius-mark` (round) for marks, `radius-control` (6px) for buttons, inputs, notices and the bar, and `radius-plate` (12px) only for the sign plate.
- **No shadows.** Surfaces separate by border and the paper/white contrast. Notices are fully outlined, never a coloured stripe down one side.
- **Motion:** only in answer to an action (a button's colour change, 120ms). Reduced motion turns it off. Nothing animates on load.
- **Focus:** a 3px `focus` blue ring with a 2px offset on everything that can be focused. Blue, so it's never mistaken for a money state.

## Responsive rules

One web app, phone first for owners and desktop first for treasurers and the operator. Breakpoints:
- **720px:** the header nav folds into Menu; two-column layouts stack; tables marked `dv-table--responsive` become lists (`dv-cards-m`).
- **600px:** the money bar legend becomes rows; Steps shows only the current step's name.
- **420px:** the plate amount steps down from 56px to 48px.
- **Tap targets:** 48px on owner and treasurer screens; the compact 36px size is for the operator console only.

## Iconography and logo

**The logo is a street-name sign:** "Dwell" in white Overpass ExtraBold on a `sign`-green blade with the white inset keyline, and "via" set small and raised, the way US street signs set "St" or "Ct". Dwellvia reads as a street in the neighborhood. All letters are outlined. Files are in the Logos asset group.

- **Which version:** the green sign on paper, surface or `ink`; the reversed sign (white blade, green keyline and letters) on `sign` green. The square "Dv" mark where space is tight (phone header, app icon, inbox avatar); the small mark, a single "D" with a heavier keyline, at 32px and below (favicon).
- **Size:** the sign is never shorter than 24px; the mark never smaller than 16px.
- **Clear space:** at least half the sign's height on every side.
- **Keep it away from the balance plate.** The logo is itself a green plate, and the balance plate must stay the one bold green element on an owner's screen. Owner pages and dues emails don't show the logo above or beside the balance: they name the HOA at the top and say "Sent by Dwellvia for Cedar Hollow HOA" in the footer, where the sign may appear at 24px.
- **"via" stays tight against "Dwell".** Never add space between them, set them on two lines or write the name as two words.
- **Don't** recolor the blade outside `sign` green or white, set it in another font, add stripes or status colors, or draw a border round the sign.

There's no icon set yet. The status marks and notice markers are the only symbols, and they're drawn in CSS. Add icons only where a word alone fails, always beside a word.

## Components and screens

Components (see each card's guidelines): Button, SignPlate, StatusMark, MoneyBar, Statement, Notice, Field, Steps, AppHeader, Table, EmptyState, DuesEmail.

Screens (full pages, responsive): OwnerBalance, OwnerClearing (phone), TreasurerHome (desktop) and TreasurerHomeMobile (the same page at 390px), RosterImport, OperatorConsole, BoardReport and BoardReportMobile, Members, TreasurerHandover, LateFeePolicy, LinkExpired (phone). Email: ReturnedPaymentEmail.

Still to design: the dues schedule settings page, the Homes list and a single home's ledger, and the cancel-and-export flow (J7).

## Consuming in the app

Classes are prefixed `dv-` and live in `components/bundle.css`; they read only the CSS variables compiled from `tokens.json`. In the Next.js app, import `tokens.css` and `bundle.css` once in the root layout, then use the classes, or port each component to a React component with the same class names. Load Overpass with `next/font/google`.

Figma: `design/figma/tokens-studio.json` in the repository holds the same tokens in the format the Tokens Studio plugin imports.
