// Roster CSV parsing (F1). Pure: no I/O, so it is unit-tested directly.
import { parseDollarsToCents } from "@/lib/money";

export type RosterRow = {
  line: number; // 1-based line in the file, for error messages
  lot: string;
  ownerName: string;
  email: string;
  address: string;
  balanceCents: number; // + owed, − credit
};

export type RosterProblem = { line: number; message: string };
export type ParsedRoster = { rows: RosterRow[]; problems: RosterProblem[] };

const HEADERS: Record<keyof Omit<RosterRow, "line">, RegExp> = {
  lot: /^(lot|unit|home|lot\s*#|lot number)$/i,
  ownerName: /^(owner|owner name|name)$/i,
  email: /^(email|e-mail|owner email)$/i,
  address: /^(address|street address)$/i,
  balanceCents: /^(balance|opening balance|amount owed|owes)$/i,
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** RFC 4180-style CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function splitCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;
  const src = text.replace(/^﻿/, ""); // Excel's byte-order mark
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export function parseRoster(text: string): ParsedRoster {
  const table = splitCsv(text).filter((r) => r.some((cell) => cell.trim() !== ""));
  if (table.length === 0) return { rows: [], problems: [{ line: 1, message: "The file is empty." }] };

  const header = table[0].map((h) => h.trim());
  const col = {} as Record<keyof typeof HEADERS, number>;
  const missing: string[] = [];
  for (const [key, re] of Object.entries(HEADERS) as [keyof typeof HEADERS, RegExp][]) {
    const idx = header.findIndex((h) => re.test(h));
    if (idx === -1 && key !== "address") missing.push(key === "balanceCents" ? "balance" : key === "ownerName" ? "owner" : key);
    col[key] = idx;
  }
  if (missing.length) {
    return { rows: [], problems: [{ line: 1, message: `Missing column: ${missing.join(", ")}. The first row must name the columns lot, owner, email and balance.` }] };
  }

  const rows: RosterRow[] = [];
  const problems: RosterProblem[] = [];
  const seenLots = new Map<string, number>();
  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const get = (k: keyof typeof HEADERS) => (col[k] >= 0 ? (cells[col[k]] ?? "").trim() : "");
    const lot = get("lot");
    const ownerName = get("ownerName").normalize("NFC");
    const email = get("email").toLowerCase();
    const rawBalance = get("balanceCents");
    const rowProblems: string[] = [];
    if (!lot) rowProblems.push("no lot");
    if (!ownerName) rowProblems.push("no owner name");
    if (!EMAIL.test(email)) rowProblems.push(email ? `"${email}" isn't an email address` : "no email");
    const balanceCents = rawBalance === "" ? 0 : parseDollarsToCents(rawBalance);
    if (balanceCents === null) rowProblems.push(`"${rawBalance}" isn't an amount`);
    if (lot && seenLots.has(lot.toLowerCase())) rowProblems.push(`lot ${lot} is also on line ${seenLots.get(lot.toLowerCase())}`);
    if (rowProblems.length) {
      problems.push({ line, message: rowProblems.join("; ") });
      return;
    }
    seenLots.set(lot.toLowerCase(), line);
    rows.push({ line, lot, ownerName, email, address: get("address"), balanceCents: balanceCents ?? 0 });
  });
  return { rows, problems };
}
