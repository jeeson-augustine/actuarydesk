/**
 * P&C claims reserving on a development triangle: chain ladder, Mack (1993) standard errors,
 * Bornhuetter–Ferguson and Cape Cod (Stanard–Bühlmann).
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */

/** Cumulative triangle: rows are origin periods, cells are cumulative amounts (shorter rows for later origins). */
export type Triangle = number[][];

export interface ParsedTriangle {
  origins: string[];
  cumulative: Triangle;
}

/**
 * Parse a pasted triangle. Each line is one origin period. An optional first cell that is a label
 * (like "2016" or "AY1") is kept as the origin name when the line has more cells than the size of the triangle allows;
 * otherwise labels are 1, 2, 3, … Blank, "-" or "NA" cells end the row.
 */
export function parseTriangle(text: string, incremental: boolean): ParsedTriangle {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) throw new Error('Paste at least two rows.');
  const rows: { label: string | null; cells: number[] }[] = [];
  lines.forEach((line, li) => {
    const raw = line.split(/\t|,|;|\s+/).map((c) => c.trim().replace(/_/g, ''));
    const cells: number[] = [];
    let label: string | null = null;
    for (let k = 0; k < raw.length; k++) {
      const c = raw[k];
      if (c === '' || c === '-' || /^na$/i.test(c)) {
        if (cells.length) break;
        continue;
      }
      const v = Number(c);
      if (!Number.isFinite(v)) {
        if (k === 0) {
          label = c;
          continue;
        }
        throw new Error(`"${c}" is not a number.`);
      }
      cells.push(v);
    }
    // A header such as "AY,12,24,36" or "Origin,1,2,3": a label then increasing development ages.
    const isHeader =
      li === 0 && (cells.length === 0 || (label !== null && cells.every((v, k) => Number.isInteger(v) && v < 1000 && (k === 0 || v > cells[k - 1]))));
    if (isHeader) return;
    if (!cells.length) throw new Error(`Row "${line}" has no numbers.`);
    rows.push({ label, cells });
  });
  // Rows of years written as the first numeric cell: detect when every row is one cell longer than a triangle.
  const n = rows.length;
  const looksLabelled = rows.every((r, i) => r.label === null && r.cells.length === n - i + 1 && r.cells[0] >= 1900 && r.cells[0] <= 2200);
  const origins: string[] = [];
  const data: Triangle = [];
  rows.forEach((r, i) => {
    let cells = r.cells;
    let label = r.label;
    if (looksLabelled) {
      label = String(cells[0]);
      cells = cells.slice(1);
    }
    origins.push(label ?? String(i + 1));
    data.push(cells);
  });
  for (let i = 0; i < n; i++) {
    if (data[i].length > n) throw new Error(`Row ${origins[i]} has more columns than there are origin periods.`);
    if (i > 0 && data[i].length > data[i - 1].length) throw new Error('Each row must be no longer than the one above (a triangle).');
  }
  if (data[0].length < 2) throw new Error('The first row needs at least two development periods.');
  const cumulative = incremental ? data.map((row) => row.reduce<number[]>((acc, v) => [...acc, (acc[acc.length - 1] ?? 0) + v], [])) : data.map((r) => r.slice());
  return { origins, cumulative };
}

export function latestDiagonal(tri: Triangle): number[] {
  return tri.map((r) => r[r.length - 1]);
}

export type FactorAverage = 'volume' | 'simple';

/** Age-to-age factors f_j (j = 0 … cols−2). */
export function developmentFactors(tri: Triangle, avg: FactorAverage = 'volume'): number[] {
  const cols = Math.max(...tri.map((r) => r.length));
  const f: number[] = [];
  for (let j = 0; j < cols - 1; j++) {
    let num = 0;
    let den = 0;
    let s = 0;
    let cnt = 0;
    for (const r of tri) {
      if (r.length > j + 1 && r[j] !== 0) {
        num += r[j + 1];
        den += r[j];
        s += r[j + 1] / r[j];
        cnt++;
      }
    }
    if (!cnt) throw new Error(`No data to estimate the factor ${j + 1}→${j + 2}.`);
    f.push(avg === 'volume' ? num / den : s / cnt);
  }
  return f;
}

export interface ChainLadderResult {
  factors: number[];
  /** Cumulative development factor to ultimate from each development age (incl. tail). */
  cdf: number[];
  tail: number;
  latest: number[];
  /** CDF applied to each origin's latest. */
  originCdf: number[];
  ultimate: number[];
  reserve: number[];
  percentReported: number[];
  totalLatest: number;
  totalUltimate: number;
  totalReserve: number;
  /** Completed (projected) cumulative square. */
  full: number[][];
}

export function chainLadder(tri: Triangle, tail = 1, avg: FactorAverage = 'volume'): ChainLadderResult {
  if (!(tail >= 1)) throw new Error('Tail factor must be 1 or more.');
  const factors = developmentFactors(tri, avg);
  const cols = factors.length + 1;
  const cdf: number[] = new Array(cols);
  cdf[cols - 1] = tail;
  for (let j = cols - 2; j >= 0; j--) cdf[j] = cdf[j + 1] * factors[j];
  const latest = latestDiagonal(tri);
  const originCdf = tri.map((r) => cdf[r.length - 1]);
  const ultimate = latest.map((l, i) => l * originCdf[i]);
  const reserve = ultimate.map((u, i) => u - latest[i]);
  const full = tri.map((r) => {
    const row = r.slice();
    for (let j = row.length; j < cols; j++) row.push(row[j - 1] * factors[j - 1]);
    return row;
  });
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  return {
    factors,
    cdf,
    tail,
    latest,
    originCdf,
    ultimate,
    reserve,
    percentReported: originCdf.map((c) => 1 / c),
    totalLatest: sum(latest),
    totalUltimate: sum(ultimate),
    totalReserve: sum(reserve),
    full,
  };
}

export interface MackResult extends ChainLadderResult {
  sigma2: number[];
  /** Standard error of each origin's reserve (Mack 1993). */
  se: number[];
  totalSe: number;
  /** Coefficient of variation of each origin's reserve. */
  cv: number[];
}

/**
 * Mack's distribution-free standard errors for chain-ladder reserves (volume-weighted factors, no tail).
 * Needs a square triangle (as many development periods as origins).
 */
export function mack(tri: Triangle): MackResult {
  const n = tri.length;
  if (tri[0].length !== n) throw new Error('Mack needs a full triangle: the first row must have as many periods as there are rows.');
  for (let i = 0; i < n; i++) if (tri[i].length !== n - i) throw new Error('Mack needs a regular triangle: row k must have n − k + 1 values.');
  if (n < 3) throw new Error('Mack needs at least 3 origin periods.');
  const cl = chainLadder(tri, 1, 'volume');
  const f = cl.factors;
  const sigma2: number[] = new Array(n - 1).fill(0);
  for (let j = 0; j < n - 2; j++) {
    const rowsJ = n - 1 - j; // rows with both j and j+1
    let s = 0;
    for (let i = 0; i < rowsJ; i++) {
      const c = tri[i][j];
      const r = tri[i][j + 1] / c - f[j];
      s += c * r * r;
    }
    sigma2[j] = rowsJ > 1 ? s / (rowsJ - 1) : NaN;
  }
  // Mack's extrapolation for the last factor.
  const a = sigma2[n - 3];
  const b = n >= 4 ? sigma2[n - 4] : a;
  sigma2[n - 2] = n >= 4 && b > 0 ? Math.min((a * a) / b, Math.min(a, b)) : a;
  // S_k: column sums of the observed C_{j,k} used in the f_k estimator.
  const S: number[] = [];
  for (let k = 0; k < n - 1; k++) {
    let s = 0;
    for (let j = 0; j <= n - 2 - k; j++) s += tri[j][k];
    S.push(s);
  }
  const ult = cl.ultimate;
  const mse: number[] = [];
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = n - 1 - i; k <= n - 2; k++) s += (sigma2[k] / (f[k] * f[k])) * (1 / cl.full[i][k] + 1 / S[k]);
    mse.push(ult[i] * ult[i] * s);
  }
  let total = mse.reduce((s, v) => s + v, 0);
  for (let i = 1; i < n; i++) {
    let later = 0;
    for (let j = i + 1; j < n; j++) later += ult[j];
    let s = 0;
    for (let k = n - 1 - i; k <= n - 2; k++) s += (2 * sigma2[k]) / (f[k] * f[k]) / S[k];
    total += ult[i] * later * s;
  }
  const se = mse.map(Math.sqrt);
  return { ...cl, sigma2, se, totalSe: Math.sqrt(total), cv: se.map((v, i) => (cl.reserve[i] > 0 ? v / cl.reserve[i] : NaN)) };
}

export interface BfResult {
  method: 'BF' | 'Cape Cod';
  elr: number[];
  /** Cape Cod: the single ELR estimated from the data. */
  capeCodElr?: number;
  latest: number[];
  expectedUltimate: number[];
  unreported: number[];
  ultimate: number[];
  reserve: number[];
  totalUltimate: number;
  totalReserve: number;
  percentReported: number[];
}

/**
 * Bornhuetter–Ferguson: ultimate = latest + premium × ELR × (1 − 1/CDF).
 * The development pattern comes from the chain ladder (optionally with a tail).
 */
export function bornhuetterFerguson(tri: Triangle, premium: number[], elr: number | number[], tail = 1): BfResult {
  if (premium.length !== tri.length) throw new Error(`Enter one premium per origin period (${tri.length}).`);
  const cl = chainLadder(tri, tail);
  const elrs = Array.isArray(elr) ? elr : tri.map(() => elr);
  return bfFrom(cl, premium, elrs, 'BF');
}

/** Cape Cod: one ELR = Σ latest / Σ (premium × % reported), then BF with that ELR. */
export function capeCod(tri: Triangle, premium: number[], tail = 1): BfResult {
  if (premium.length !== tri.length) throw new Error(`Enter one premium per origin period (${tri.length}).`);
  const cl = chainLadder(tri, tail);
  const used = premium.reduce((s, p, i) => s + p * cl.percentReported[i], 0);
  if (!(used > 0)) throw new Error('Premiums must be positive.');
  const elr = cl.totalLatest / used;
  const r = bfFrom(cl, premium, tri.map(() => elr), 'Cape Cod');
  return { ...r, capeCodElr: elr };
}

function bfFrom(cl: ChainLadderResult, premium: number[], elr: number[], method: BfResult['method']): BfResult {
  const expectedUltimate = premium.map((p, i) => p * elr[i]);
  const unreported = expectedUltimate.map((e, i) => e * (1 - cl.percentReported[i]));
  const ultimate = unreported.map((u, i) => cl.latest[i] + u);
  return {
    method,
    elr,
    latest: cl.latest,
    expectedUltimate,
    unreported,
    ultimate,
    reserve: unreported,
    totalUltimate: ultimate.reduce((s, v) => s + v, 0),
    totalReserve: unreported.reduce((s, v) => s + v, 0),
    percentReported: cl.percentReported,
  };
}

/** Taylor & Ashe (1983) incremental paid triangle, as used by Mack (1993). */
export const TAYLOR_ASHE_INCREMENTAL = `357848 766940 610542 482940 527326 574398 146342 139950 227229 67948
352118 884021 933894 1183289 445745 320996 527804 266172 425046
290507 1001799 926219 1016654 750816 146923 495992 280405
310608 1108250 776189 1562400 272482 352053 206286
443160 693190 991983 769488 504851 470639
396132 937085 847498 805037 705960
440832 847631 1131398 1063269
359480 1061648 1443370
376686 986608
344014`;
