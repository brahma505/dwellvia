import { describe, expect, it } from "vitest";
import { cyclesDue, daysBetween, lateFeeCents, todayIn, type LateFeePolicy } from "./rules";

describe("cyclesDue", () => {
  it("lists quarterly cycles in the window, oldest first, with stable keys", () => {
    expect(cyclesDue({ frequency: "quarterly", firstDueDate: "2026-01-01" }, "2026-03-01", "2026-12-31")).toEqual([
      { cycleKey: "2026-Q2", dueDate: "2026-04-01", label: "Second-quarter 2026 dues" },
      { cycleKey: "2026-Q3", dueDate: "2026-07-01", label: "Third-quarter 2026 dues" },
      { cycleKey: "2026-Q4", dueDate: "2026-10-01", label: "Fourth-quarter 2026 dues" },
    ]);
  });

  it("clamps the 31st to short months and crosses the year end", () => {
    const due = cyclesDue({ frequency: "monthly", firstDueDate: "2026-12-31" }, "2026-01-01", "2027-02-28").map((c) => c.dueDate);
    expect(due).toEqual(["2026-12-31", "2027-01-31", "2027-02-28"]);
  });

  it("includes both ends of the window and nothing before the first due date", () => {
    expect(cyclesDue({ frequency: "annual", firstDueDate: "2027-01-01" }, "2020-01-01", "2027-01-01").map((c) => c.cycleKey)).toEqual(["2027"]);
  });
});

describe("lateFeeCents (LATE-1: only as the written policy says)", () => {
  const flat: LateFeePolicy = { graceDays: 15, feeType: "flat", feeCents: 2500, feeBps: null, maxFeeCents: null, onlyAfterNoticeDelivered: true };

  it("charges nothing without a policy", () => {
    expect(lateFeeCents(null, { overdueCents: 18500, daysLate: 90, noticeDelivered: true })).toBe(0);
  });
  it("charges nothing within the grace period, including its last day", () => {
    expect(lateFeeCents(flat, { overdueCents: 18500, daysLate: 15, noticeDelivered: true })).toBe(0);
    expect(lateFeeCents(flat, { overdueCents: 18500, daysLate: 16, noticeDelivered: true })).toBe(2500);
  });
  it("waits for a delivered notice when the policy requires one", () => {
    expect(lateFeeCents(flat, { overdueCents: 18500, daysLate: 40, noticeDelivered: false })).toBe(0);
  });
  it("charges nothing when nothing is overdue", () => {
    expect(lateFeeCents(flat, { overdueCents: 0, daysLate: 40, noticeDelivered: true })).toBe(0);
  });
  it("applies a percentage, rounded to the cent, capped at the maximum", () => {
    const pct: LateFeePolicy = { ...flat, feeType: "percent", feeCents: null, feeBps: 1000, maxFeeCents: null };
    expect(lateFeeCents(pct, { overdueCents: 18555, daysLate: 20, noticeDelivered: true })).toBe(1856);
    expect(lateFeeCents({ ...pct, maxFeeCents: 1000 }, { overdueCents: 18555, daysLate: 20, noticeDelivered: true })).toBe(1000);
  });
});

describe("dates", () => {
  it("counts whole days across a daylight-saving change", () => {
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
  });
  it("uses the HOA's time zone for today", () => {
    const now = new Date("2026-12-10T05:00:00Z"); // 9 PM on Dec 9 in Los Angeles
    expect(todayIn("America/Los_Angeles", now)).toBe("2026-12-09");
    expect(todayIn("America/New_York", now)).toBe("2026-12-10");
  });
});
