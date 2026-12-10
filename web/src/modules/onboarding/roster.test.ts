import { describe, expect, it } from "vitest";
import { parseRoster, splitCsv } from "./roster";

describe("splitCsv", () => {
  it("handles quotes, doubled quotes, commas and newlines inside quotes, CRLF and a BOM", () => {
    const text = '﻿lot,owner\r\n1,"Fisk, Tom ""T"""\r\n2,"line\nbreak"\r\n';
    expect(splitCsv(text)).toEqual([["lot", "owner"], ["1", 'Fisk, Tom "T"'], ["2", "line\nbreak"]]);
  });
});

describe("parseRoster", () => {
  it("reads rows, with credits as negative cents and a blank balance as zero", () => {
    const r = parseRoster('Lot,Owner,Email,Balance\n1,Rosa,ROSA@Example.test,"$1,234.50"\n2,Ana,ana@example.test,-25\n3,Jo,jo@example.test,\n');
    expect(r.problems).toEqual([]);
    expect(r.rows.map((x) => [x.lot, x.email, x.balanceCents])).toEqual([
      ["1", "rosa@example.test", 123450],
      ["2", "ana@example.test", -2500],
      ["3", "jo@example.test", 0],
    ]);
  });

  it("names a missing required column", () => {
    const r = parseRoster("lot,owner,balance\n1,Rosa,0\n");
    expect(r.rows).toEqual([]);
    expect(r.problems[0].message).toMatch(/Missing column: email/);
  });

  it("reports every bad row with its line number and keeps the good ones", () => {
    const r = parseRoster("lot,owner,email,balance\n1,Rosa,rosa@example.test,0\n1,Dup,dup@example.test,0\n,NoLot,not-an-email,abc\n");
    expect(r.rows).toHaveLength(1);
    expect(r.problems).toEqual([
      { line: 3, message: "lot 1 is also on line 2" },
      { line: 4, message: 'no lot; "not-an-email" isn\'t an email address; "abc" isn\'t an amount' },
    ]);
  });

  it("rejects an empty file", () => {
    expect(parseRoster("\n\n").problems[0].message).toBe("The file is empty.");
  });
});
