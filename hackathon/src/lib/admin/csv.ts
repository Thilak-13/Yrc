/**
 * CSV writing that is safe to open in Excel / Google Sheets.
 *
 * Formula injection: a text cell beginning with = + - @, a tab or a carriage return is
 * prefixed with a single quote so spreadsheets show it as text instead of running it.
 * Numbers are written as-is (they can't carry formulas).
 */

export type CsvValue = string | number | boolean | Date | null | undefined;

const DANGEROUS_START = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (DANGEROUS_START.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s) || s !== s.trim()) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(","));
  // BOM so Excel reads UTF-8 (₹, Tamil names, etc.) correctly; CRLF line endings per RFC 4180.
  return "﻿" + lines.join("\r\n") + "\r\n";
}
