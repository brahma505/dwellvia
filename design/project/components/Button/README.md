# Button

Buttons say exactly what happens, verb first, in sentence case: "Pay $185.00", "Save 45 homes", "Send January notices".

- **Primary** (`dv-btn dv-btn--primary`, sign green): at most one per screen, for the thing the screen is for. On the owner page that is paying.
- **Secondary** (`dv-btn`): other actions beside it.
- **Quiet** (`dv-btn--quiet`): a link-weight action, such as "Send me a new link".
- **Danger** (`dv-btn--danger`): removes access or reverses money. Pair it with a confirmation that repeats the name ("Remove Sam Ortiz from the board?").
- **Compact** (`dv-btn--compact`, 36px): the operator console and dense tables only. Owner and treasurer screens keep the 48px target.
- **Block** (`dv-btn--block`): full width on phones for the one primary action.

A pay button always carries the amount. The amount on the button equals the amount still due minus any amount clearing, so it never invites a second payment. When that is zero, show no pay button at all.
