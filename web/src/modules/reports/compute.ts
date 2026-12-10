// Pure report math (F8). Unit-tested directly.

export type Entry = { amountCents: number; effectiveDate: string; createdAt: string };

/**
 * The date of the oldest charge that is still unpaid, applying credits and payments to the oldest
 * charges first. Null when nothing is owed.
 */
export function unpaidSince(entries: Entry[]): string | null {
  const sorted = [...entries].sort((a, b) =>
    a.effectiveDate === b.effectiveDate ? a.createdAt.localeCompare(b.createdAt) : a.effectiveDate.localeCompare(b.effectiveDate));
  const open: { date: string; left: number }[] = [];
  let credit = 0; // payments made before (or beyond) the charges they pay
  for (const e of sorted) {
    if (e.amountCents > 0) {
      let left = e.amountCents;
      const used = Math.min(credit, left);
      credit -= used;
      left -= used;
      if (left > 0) open.push({ date: e.effectiveDate, left });
    } else {
      let pay = -e.amountCents;
      while (pay > 0 && open.length) {
        const used = Math.min(pay, open[0].left);
        open[0].left -= used;
        pay -= used;
        if (open[0].left === 0) open.shift();
      }
      credit += pay;
    }
  }
  return open.length ? open[0].date : null;
}

export function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  // Prefix formula-looking text so spreadsheets don't run it; plain numbers stay numbers.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function monthBounds(month: string): { start: string; end: string; label: string } {
  const [y, m] = month.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const end = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return { start, end, label };
}
