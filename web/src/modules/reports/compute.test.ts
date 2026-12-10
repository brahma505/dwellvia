import { describe, expect, it } from "vitest";
import { formatCents, parseDollarsToCents } from "@/lib/money";
import { csvCell, monthBounds, toCsv, unpaidSince } from "./compute";

const e = (amountCents: number, effectiveDate: string, createdAt = `${effectiveDate}T12:00:00Z`) => ({ amountCents, effectiveDate, createdAt });

describe("unpaidSince", () => {
  it("is null when everything is paid", () => {
    expect(unpaidSince([e(18500, "2026-01-01"), e(-18500, "2026-01-05")])).toBeNull();
  });
  it("applies payments to the oldest charge first", () => {
    expect(unpaidSince([e(18500, "2026-01-01"), e(18500, "2026-04-01"), e(-18500, "2026-04-03")])).toBe("2026-04-01");
  });
  it("uses a prepayment or credit against later charges", () => {
    expect(unpaidSince([e(-2500, "2025-12-01"), e(18500, "2026-01-01")])).toBe("2026-01-01");
    expect(unpaidSince([e(-18500, "2025-12-01"), e(18500, "2026-01-01")])).toBeNull();
  });
  it("re-opens a charge when its payment is reversed", () => {
    expect(unpaidSince([e(18500, "2026-01-01"), e(-18500, "2026-01-02"), e(18500, "2026-01-06")])).toBe("2026-01-06");
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas but keeps negative numbers", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-185.00")).toBe("-185.00");
    expect(csvCell(-18500)).toBe("-18500");
  });
  it("quotes commas and newlines and ends rows with CRLF", () => {
    expect(toCsv([["Fisk, Tom", "a\nb", null]])).toBe(`"Fisk, Tom","a\nb",\r\n`);
  });
});

describe("monthBounds", () => {
  it("rolls December into January", () => {
    expect(monthBounds("2026-12")).toEqual({ start: "2026-12-01", end: "2027-01-01", label: "December 2026" });
  });
});

describe("money", () => {
  it("parses common ways of writing an amount, in integer cents", () => {
    expect(parseDollarsToCents("$1,234.5")).toBe(123450);
    expect(parseDollarsToCents("(25)")).toBe(-2500);
    expect(parseDollarsToCents("0.1")).toBe(10);
    expect(parseDollarsToCents("1.234")).toBeNull();
    expect(parseDollarsToCents("12abc")).toBeNull();
  });
  it("formats cents as dollars", () => {
    expect(formatCents(-2500)).toBe("-$25.00");
  });
});
