// Money is integer cents everywhere. Formatting and parsing live here so no page does float math.

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatCents(cents: number): string {
  return usd.format(cents / 100);
}

/** "$1,234.56", "1234.5", "-20" → cents. Returns null for anything that isn't a plain amount. */
export function parseDollarsToCents(input: string): number | null {
  const cleaned = input.trim().replace(/[$,\s]/g, "");
  const negative = cleaned.startsWith("-") || (cleaned.startsWith("(") && cleaned.endsWith(")"));
  const digits = cleaned.replace(/^[-(]|\)$/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(digits)) return null;
  const [whole, frac = ""] = digits.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}
