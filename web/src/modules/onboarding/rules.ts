// Pure dues-schedule and late-fee rules (F1, LATE-1). Unit-tested directly.

export type Frequency = "monthly" | "quarterly" | "annual";
export type DuesCycle = { cycleKey: string; dueDate: string; label: string };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function parseDate(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

function iso(y: number, m: number, d: number): string {
  // Clamp the day to the month's length (a schedule starting on the 31st falls on the 30th in April).
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

function cycleFor(frequency: Frequency, y: number, m: number): { key: string; label: string } {
  if (frequency === "monthly") return { key: `${y}-${String(m).padStart(2, "0")}`, label: `${MONTHS[m - 1]} ${y} dues` };
  if (frequency === "annual") return { key: `${y}`, label: `${y} annual dues` };
  const q = Math.floor((m - 1) / 3) + 1;
  const names = ["First", "Second", "Third", "Fourth"];
  return { key: `${y}-Q${q}`, label: `${names[q - 1]}-quarter ${y} dues` };
}

/** Dues cycles whose due date is in [from, to], both ISO dates, oldest first. */
export function cyclesDue(schedule: { frequency: Frequency; firstDueDate: string }, from: string, to: string): DuesCycle[] {
  const step = schedule.frequency === "monthly" ? 1 : schedule.frequency === "quarterly" ? 3 : 12;
  const start = parseDate(schedule.firstDueDate);
  const out: DuesCycle[] = [];
  for (let i = 0; i < 1200; i++) {
    const months = start.m - 1 + i * step;
    const y = start.y + Math.floor(months / 12);
    const m = (months % 12) + 1;
    const dueDate = iso(y, m, start.d);
    if (dueDate > to) break;
    if (dueDate >= from) {
      const c = cycleFor(schedule.frequency, y, m);
      out.push({ cycleKey: c.key, dueDate, label: c.label });
    }
  }
  return out;
}

export type LateFeePolicy = {
  graceDays: number;
  feeType: "flat" | "percent";
  feeCents: number | null;
  feeBps: number | null;
  maxFeeCents: number | null;
  onlyAfterNoticeDelivered: boolean;
};

/**
 * The late fee for one overdue charge, exactly as the board's written policy says (LATE-1).
 * No policy means no fee. Returns 0 until the grace period has passed, and 0 while the
 * owner's notice hasn't been delivered if the policy requires that.
 */
export function lateFeeCents(
  policy: LateFeePolicy | null,
  args: { overdueCents: number; daysLate: number; noticeDelivered: boolean },
): number {
  if (!policy) return 0;
  if (args.overdueCents <= 0) return 0;
  if (args.daysLate <= policy.graceDays) return 0;
  if (policy.onlyAfterNoticeDelivered && !args.noticeDelivered) return 0;
  let fee = policy.feeType === "flat"
    ? policy.feeCents ?? 0
    : Math.round((args.overdueCents * (policy.feeBps ?? 0)) / 10000);
  if (policy.maxFeeCents !== null) fee = Math.min(fee, policy.maxFeeCents);
  return Math.max(0, fee);
}

function utcDay(isoDate: string): number {
  const { y, m, d } = parseDate(isoDate);
  return Date.UTC(y, m - 1, d);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((utcDay(toIso) - utcDay(fromIso)) / 86_400_000);
}

/** Today's date (YYYY-MM-DD) in the HOA's time zone, so jobs post dues on the HOA's calendar (D6 JOBS). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
