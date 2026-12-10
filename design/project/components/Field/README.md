# Field

Label above, input, then one hint or one error. Labels name the thing in the HOA's words ("Quarterly dues", not "Amount").

- Inputs are 48px tall with a 1.5px `line-strong` border; errors switch to a 2px `stop` border and a message that says how to fix it.
- Money inputs show a fixed "$" prefix and use tabular figures; store cents.
- Link the error with `aria-describedby` and set `aria-invalid`.
