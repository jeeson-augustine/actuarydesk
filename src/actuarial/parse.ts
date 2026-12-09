/**
 * Parsing pasted numbers and CSV tables.
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */

/** Parse a list of numbers separated by commas, spaces, semicolons, tabs or new lines. Accepts "1.5%" as 0.015. */
export function parseSeries(text: string): number[] {
  const out: number[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const tok = raw.trim();
    if (!tok) continue;
    const pct = tok.endsWith('%');
    const v = Number(pct ? tok.slice(0, -1) : tok);
    if (!Number.isFinite(v)) throw new Error(`"${tok}" is not a number.`);
    out.push(pct ? v / 100 : v);
  }
  return out;
}

export interface Table {
  headers: string[];
  /** columns[j][i] = value in row i of column j */
  columns: number[][];
}

/** Parse a CSV/TSV table with an optional header row. Rows with any blank or non-numeric cell are skipped. */
export function parseTable(text: string): Table {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw new Error('Paste some data first.');
  const split = (l: string) => l.split(/\t|,|;/).map((c) => c.trim());
  const first = split(lines[0]);
  const isHeader = first.some((c) => c !== '' && !Number.isFinite(Number(c.replace(/%$/, ''))));
  const width = first.length;
  const headers = isHeader ? first : first.map((_, i) => `Series ${i + 1}`);
  const columns: number[][] = headers.map(() => []);
  for (const line of isHeader ? lines.slice(1) : lines) {
    const cells = split(line);
    if (cells.length < width) continue;
    const nums = cells.slice(0, width).map((c) => {
      const pct = c.endsWith('%');
      const v = Number(pct ? c.slice(0, -1) : c);
      return c === '' ? NaN : pct ? v / 100 : v;
    });
    if (nums.some((v) => !Number.isFinite(v))) continue;
    nums.forEach((v, j) => columns[j].push(v));
  }
  if (columns[0].length < 2) throw new Error('Need at least two numeric rows.');
  return { headers, columns };
}

/** Simple returns from a price series. */
export function pricesToReturns(prices: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < prices.length; i++) r.push(prices[i] / prices[i - 1] - 1);
  return r;
}

/** Parse a user-typed number; accepts commas as thousands separators and a trailing %. */
export function num(text: string): number {
  let t = text.trim().replace(/[\s']/g, '');
  if (!t) return NaN;
  if (/^[-+]?[1-9]\d{0,2}(,\d{3})+(\.\d+)?%?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  const pct = t.endsWith('%');
  const v = Number(pct ? t.slice(0, -1) : t);
  return pct ? v / 100 : v;
}
