# DuesEmail

The dues notice (PRD J2). Subject: "Cedar Hollow HOA dues: $185.00 due January 1". The plate repeats what the owner owes; one button opens their balance link.

- Sent from the HOA's own verified sending domain (SPF, DKIM, DMARC), so it can't easily be spoofed.
- Always include the sentence about never asking for bank logins.
- Reminder emails reuse this layout with the label "Reminder: first-quarter dues for Lot 14"; returned-payment emails swap the plate for a Problem notice.
- Email clients need inline styles: when this ships, compile the tokens into inline CSS.
