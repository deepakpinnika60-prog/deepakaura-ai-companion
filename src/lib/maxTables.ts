/** Turns the tables inside a MAX result into a spreadsheet file (CSV opens straight in Excel / Google Sheets). Browser-safe. */

const clean = (c: string) => c.trim().replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|__|`/g, "").replace(/<br\s*\/?>/gi, " ");
const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((c) => clean(c.replace(/\\\|/g, "|")));
const isRule = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

/** Every markdown table in the text, as rows of cells (header row first). */
export function mdTables(md: string): string[][][] {
  const lines = md.split("\n");
  const out: string[][][] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const head = lines[i] ?? ""; const rule = lines[i + 1] ?? "";
    if (!head.includes("|") || !isRule(rule)) continue;
    const rows = [cells(head)];
    let j = i + 2;
    for (; j < lines.length && (lines[j] ?? "").trim().includes("|") && (lines[j] ?? "").trim() !== ""; j++) rows.push(cells(lines[j] ?? ""));
    if (rows.length > 1) out.push(rows);
    i = j - 1;
  }
  return out;
}

const csvCell = (raw: string) => {
  const c = /^[=+@]/.test(raw) || /^-(?!\d)/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c;
};

/** All tables as one CSV (a blank line between tables). Starts with a BOM so Excel reads ₹ and Telugu correctly; formula-looking cells are neutralised. */
export function tablesCsv(tables: string[][][]): string {
  return "\uFEFF" + tables.map((t) => t.map((r) => r.map(csvCell).join(",")).join("\r\n")).join("\r\n\r\n") + "\r\n";
}
