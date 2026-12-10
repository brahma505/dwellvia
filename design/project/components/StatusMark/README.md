# StatusMark

The state of one payment or one home's balance, as a shape plus a word. The shape carries the state for people who can't tell the colours apart: **solid dot** = paid, **hatched dot** = clearing, **thin ring** = due, **heavy ring** = overdue, **slashed dot** = returned, **ringed tint** = credit. They are round on purpose: a square outline reads as a checkbox.

| Mark | Means | Comes from |
|---|---|---|
| Paid | Money has settled | `payments.status = succeeded` |
| Clearing | A bank payment is on its way (ACH, about 4 business days) | `processing` |
| Due | Charged, not yet late | balance > 0 inside grace days |
| Overdue | Past grace days in the written late-fee policy | balance > 0 after grace |
| Returned | The bank sent the money back, or it failed | `failed`, `disputed` |
| Credit | The home paid more than it owes | balance < 0 |

Always use these six words. Never "processing", "pending" or "failed" in anything a person reads.
