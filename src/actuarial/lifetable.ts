/**
 * Life tables: built-in public-domain and formula-based tables, parametric laws, CSV import,
 * and survival functions (integer and fractional ages).
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import { SSA_2022_FEMALE_QX, SSA_2022_MALE_QX } from './tables-data';

export interface LifeTable {
  id: string;
  name: string;
  /** Where the rates come from, shown in the app. */
  source: string;
  /** Age of the first q_x. */
  minAge: number;
  /** qx[k] is the one-year death probability at age minAge + k. The last entry is 1. */
  qx: number[];
  builtIn?: boolean;
}

export type FractionalAssumption = 'UDD' | 'CF';

export function maxAge(t: LifeTable): number {
  return t.minAge + t.qx.length - 1;
}

export function q(t: LifeTable, x: number): number {
  if (!Number.isInteger(x)) throw new Error('Age must be a whole number.');
  if (x < t.minAge) throw new Error(`${t.name} starts at age ${t.minAge}.`);
  if (x > maxAge(t)) return 1;
  return t.qx[x - t.minAge];
}

/** l_x with l_{minAge} = radix, for every age from minAge to maxAge + 1. */
export function lx(t: LifeTable, radix = 100000): number[] {
  const out = [radix];
  for (const qq of t.qx) out.push(out[out.length - 1] * (1 - qq));
  return out;
}

/** Makeham law μ_x = A + B c^x: one-year survival probability at age x. */
export function makehamP(A: number, B: number, c: number, x: number, t = 1): number {
  if (c === 1) return Math.exp(-(A + B) * t);
  return Math.exp(-A * t - (B * Math.pow(c, x) * (Math.pow(c, t) - 1)) / Math.log(c));
}

/** Build a table from Makeham's law (B > 0, c > 1; A = 0 gives Gompertz). Rates stop at maxAge where q = 1. */
export function makehamTable(
  id: string,
  name: string,
  source: string,
  A: number,
  B: number,
  c: number,
  fromAge: number,
  toAge = 130,
): LifeTable {
  if (!(B >= 0 && c >= 1 && A > -B)) throw new Error('Need B ≥ 0, c ≥ 1 and A + B > 0.');
  const qx: number[] = [];
  for (let x = fromAge; x < toAge; x++) qx.push(1 - makehamP(A, B, c, x));
  qx.push(1);
  return { id, name, source, minAge: fromAge, qx };
}

/** De Moivre's law with limiting age ω: q_x = 1 / (ω − x). */
export function deMoivreTable(omega: number, fromAge = 0): LifeTable {
  if (!(Number.isInteger(omega) && omega > fromAge)) throw new Error('ω must be a whole number above the starting age.');
  const qx: number[] = [];
  for (let x = fromAge; x < omega; x++) qx.push(1 / (omega - x));
  return { id: `demoivre-${omega}`, name: `De Moivre ω = ${omega}`, source: 'Uniform survival to ω (textbook law)', minAge: fromAge, qx };
}

/** Constant force μ: q_x = 1 − e^{−μ}, run until survival is negligible (e^{−40}). */
export function constantForceTable(mu: number, fromAge = 0): LifeTable {
  if (!(mu > 0)) throw new Error('μ must be positive.');
  const qx: number[] = [];
  const years = Math.min(5000, Math.ceil(40 / mu));
  for (let k = 0; k < years; k++) qx.push(1 - Math.exp(-mu));
  qx.push(1);
  return { id: `cf-${mu}`, name: `Constant force μ = ${mu}`, source: 'Exponential survival (textbook law)', minAge: fromAge, qx };
}

function fromQx(id: string, name: string, source: string, minAge: number, rates: number[]): LifeTable {
  const qx = rates.slice();
  if (qx[qx.length - 1] !== 1) qx.push(1);
  return { id, name, source, minAge, qx, builtIn: true };
}

/**
 * Standard Ultimate Life Table (SOA): Makeham with A = 0.00022, B = 2.7×10⁻⁶, c = 1.124, from age 20.
 * The table is defined by this published formula, so it is generated here rather than copied.
 */
export const SULT: LifeTable = {
  ...makehamTable(
    'sult',
    'Standard Ultimate (SULT)',
    'Society of Actuaries Standard Ultimate Life Table: Makeham law A = 0.00022, B = 2.7e-6, c = 1.124, ages 20+',
    0.00022,
    2.7e-6,
    1.124,
    20,
  ),
  builtIn: true,
};

export const SSA_MALE = fromQx(
  'ssa2022m',
  'US SSA 2022 male',
  'US Social Security Administration, Period Life Table 2022 (2025 Trustees Report). Public domain.',
  0,
  SSA_2022_MALE_QX,
);
export const SSA_FEMALE = fromQx(
  'ssa2022f',
  'US SSA 2022 female',
  'US Social Security Administration, Period Life Table 2022 (2025 Trustees Report). Public domain.',
  0,
  SSA_2022_FEMALE_QX,
);

export const BUILT_IN_TABLES: LifeTable[] = [SULT, SSA_MALE, SSA_FEMALE];

/**
 * Parse an imported table: lines of "age,qx" or "age,lx" (a header row is optional; a column named lx or l_x,
 * or a first value above 1, means l_x). Ages must be consecutive.
 */
export function parseTableCsv(text: string, name: string): LifeTable {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw new Error('Paste the table first.');
  let isL = false;
  const header = lines[0].split(/[\t,;\s]+/);
  const hasHeader = header.some((c) => c !== '' && !Number.isFinite(Number(c)));
  if (hasHeader) isL = /^l/i.test(header[1] ?? '');
  const pairs: [number, number][] = [];
  for (const line of hasHeader ? lines.slice(1) : lines) {
    const cells = line.split(/[\t,;\s]+/).filter(Boolean);
    if (cells.length < 2) continue;
    const age = Number(cells[0]);
    const v = Number(cells[1]);
    if (!Number.isInteger(age) || !Number.isFinite(v)) throw new Error(`Cannot read the line "${line}".`);
    pairs.push([age, v]);
  }
  if (pairs.length < 2) throw new Error('Need at least two ages.');
  for (let k = 1; k < pairs.length; k++) if (pairs[k][0] !== pairs[k - 1][0] + 1) throw new Error(`Ages must be consecutive (gap after ${pairs[k - 1][0]}).`);
  if (!hasHeader) isL = pairs[0][1] > 1;
  let qx: number[];
  if (isL) {
    qx = [];
    for (let k = 0; k < pairs.length - 1; k++) {
      if (!(pairs[k][1] > 0)) break;
      qx.push(1 - pairs[k + 1][1] / pairs[k][1]);
    }
    qx.push(1);
  } else {
    qx = pairs.map((p) => p[1]);
    if (qx.some((v) => v < 0 || v > 1)) throw new Error('Every q_x must be between 0 and 1.');
    if (qx[qx.length - 1] !== 1) qx.push(1);
  }
  const trimmed = name.trim() || 'Imported table';
  return {
    id: `custom-${Date.now().toString(36)}`,
    name: trimmed,
    source: `Imported by you (${isL ? 'l_x' : 'q_x'}, ages ${pairs[0][0]}–${pairs[pairs.length - 1][0]})`,
    minAge: pairs[0][0],
    qx,
  };
}

/** {}_t p_x for integer x and any t ≥ 0. Fractional years use UDD (default) or constant force within each year. */
export function tpx(t: LifeTable, x: number, dur: number, frac: FractionalAssumption = 'UDD'): number {
  if (dur < 0) throw new Error('Duration must be zero or more.');
  let p = 1;
  const whole = Math.floor(dur + 1e-12);
  for (let k = 0; k < whole; k++) {
    p *= 1 - q(t, x + k);
    if (p === 0) return 0;
  }
  const s = dur - whole;
  if (s > 1e-12) {
    const qq = q(t, x + whole);
    // Partial year at age x+whole: UDD sp = 1 − s q ; constant force sp = (1 − q)^s.
    p *= frac === 'UDD' ? 1 - s * qq : Math.pow(1 - qq, s);
  }
  return p;
}

/** {}_{t|u} q_x: probability of dying between t and t + u. */
export function deferredQ(t: LifeTable, x: number, d: number, u: number, frac: FractionalAssumption = 'UDD'): number {
  return tpx(t, x, d, frac) - tpx(t, x, d + u, frac);
}

/** Survival probabilities kp_x for k = 0 … until it reaches zero. */
export function survivalVector(t: LifeTable, x: number): number[] {
  q(t, x);
  const out = [1];
  for (let age = x; age <= maxAge(t); age++) out.push(out[out.length - 1] * (1 - q(t, age)));
  return out;
}

/** Curtate expectation e_x (whole years) and complete expectation e̊_x (UDD: e_x + ½), optionally limited to n years. */
export function lifeExpectancy(t: LifeTable, x: number, n = Infinity): { curtate: number; complete: number } {
  const s = survivalVector(t, x);
  let curtate = 0;
  let complete = 0;
  for (let k = 1; k < s.length && k - 1 < n; k++) {
    if (k <= n) curtate += s[k];
    // ∫ over year k−1..k of sp under UDD = (s[k−1] + s[k]) / 2
    complete += (s[k - 1] + s[k]) / 2;
  }
  return { curtate, complete };
}
