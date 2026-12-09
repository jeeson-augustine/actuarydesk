/**
 * Life contingencies: insurances, annuities, premiums, reserves, joint lives and commutation functions.
 * Notation follows standard actuarial texts (e.g. Dickson, Hardy & Waters, "Actuarial Mathematics for Life
 * Contingent Risks"). Ages and terms are whole years; m-thly and continuous values use UDD.
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import { maxAge, q, survivalVector, type LifeTable } from './lifetable';

export type Timing = 'annual' | 'mthly' | 'continuous';

export interface LifeBasis {
  table: LifeTable;
  /** Annual effective interest rate. */
  i: number;
}

function checkRate(i: number) {
  if (!(i > -1) || !Number.isFinite(i)) throw new Error('Interest rate must be above −100%.');
}

/** Number of years until the table runs out, from age x. */
function horizon(table: LifeTable, x: number): number {
  return maxAge(table) - x + 1;
}

function cap(table: LifeTable, x: number, n: number): number {
  return Math.min(n, horizon(table, x));
}

/** ä_{x:n} (annuity-due), n = Infinity for whole life. */
export function annuityDue({ table, i }: LifeBasis, x: number, n = Infinity): number {
  checkRate(i);
  const s = survivalVector(table, x);
  const v = 1 / (1 + i);
  const N = cap(table, x, n);
  let a = 0;
  for (let k = 0; k < N; k++) a += Math.pow(v, k) * s[k];
  return a;
}

/** A^1_{x:n}: term insurance paying 1 at the end of the year of death within n years. */
export function termInsurance({ table, i }: LifeBasis, x: number, n = Infinity): number {
  checkRate(i);
  const s = survivalVector(table, x);
  const v = 1 / (1 + i);
  const N = cap(table, x, n);
  let A = 0;
  for (let k = 0; k < N; k++) A += Math.pow(v, k + 1) * s[k] * q(table, x + k);
  return A;
}

/** nE_x: pure endowment of 1 at time n. */
export function pureEndowment({ table, i }: LifeBasis, x: number, n: number): number {
  checkRate(i);
  if (n === 0) return 1;
  const s = survivalVector(table, x);
  const p = n < s.length ? s[n] : 0;
  return Math.pow(1 + i, -n) * p;
}

export const wholeLife = (b: LifeBasis, x: number) => termInsurance(b, x, Infinity);
export const endowment = (b: LifeBasis, x: number, n: number) => termInsurance(b, x, n) + pureEndowment(b, x, n);

/** Rate conversions used for m-thly and continuous values. */
export function iM(i: number, m: number) {
  return m * (Math.pow(1 + i, 1 / m) - 1);
}
export function dM(i: number, m: number) {
  return m * (1 - Math.pow(1 + i, -1 / m));
}
export function delta(i: number) {
  return Math.log(1 + i);
}

/** UDD α(m) and β(m) for ä^{(m)} = α(m) ä − β(m)(1 − nE). */
export function alphaBeta(i: number, m: number): { alpha: number; beta: number } {
  if (i === 0) return { alpha: 1, beta: (m - 1) / (2 * m) };
  const d = i / (1 + i);
  return { alpha: (i * d) / (iM(i, m) * dM(i, m)), beta: (i - iM(i, m)) / (iM(i, m) * dM(i, m)) };
}

export type BenefitType = 'whole' | 'term' | 'endowment' | 'pure';

export interface ProductValues {
  /** Insurance APV per 1 of benefit (insurance part at the chosen timing). */
  A: number;
  /** Annuity-due APV at the chosen payment frequency, payable for the same term (whole life: for life). */
  annuityDue: number;
  /** Annuity-immediate APV (annual timing only; m-thly: ä^(m) − (1 − nE)/m). */
  annuityImmediate: number;
  /** nE_x (0 for whole life). */
  E: number;
}

/**
 * APVs of a benefit of 1 for life aged x, term n (ignored for whole life), at a timing.
 * m-thly: insurance pays at the end of the 1/m-year of death; annuity is paid m times a year in advance.
 */
export function productValues(b: LifeBasis, x: number, type: BenefitType, n: number, timing: Timing = 'annual', m = 12): ProductValues {
  const term = type === 'whole' ? Infinity : n;
  if (type !== 'whole' && !(Number.isInteger(n) && n > 0)) throw new Error('Term must be a whole number of years.');
  const E = type === 'whole' ? 0 : pureEndowment(b, x, term);
  const A1 = termInsurance(b, x, term);
  const ad = annuityDue(b, x, term);
  const { i } = b;
  let ins: number;
  let due: number;
  let imm: number;
  if (timing === 'annual') {
    ins = A1;
    due = ad;
    imm = ad - 1 + E;
  } else if (timing === 'mthly') {
    ins = i === 0 ? A1 : (i / iM(i, m)) * A1;
    const { alpha, beta } = alphaBeta(i, m);
    due = alpha * ad - beta * (1 - E);
    imm = due - (1 - E) / m;
  } else {
    ins = i === 0 ? A1 : (i / delta(i)) * A1;
    const dl = delta(i);
    const { alpha, beta } = i === 0 ? { alpha: 1, beta: 0.5 } : { alpha: (i * (i / (1 + i))) / (dl * dl), beta: (i - dl) / (dl * dl) };
    due = alpha * ad - beta * (1 - E);
    imm = due;
  }
  const A = type === 'pure' ? E : type === 'term' ? ins : type === 'endowment' ? ins + E : ins;
  return { A, annuityDue: due, annuityImmediate: imm, E };
}

export interface PremiumResult {
  premium: number;
  apvBenefit: number;
  apvPremiumAnnuity: number;
  /** Reserves at the start of each year t = 0..term (before the premium), per unit of benefit × benefit. */
  reserves: { t: number; reserve: number }[];
}

/**
 * Net (equivalence-principle) level annual premium payable in advance for h years (h ≤ term),
 * with annual benefits, and prospective net premium reserves tV for each policy year.
 */
export function netPremium(
  b: LifeBasis,
  x: number,
  type: BenefitType,
  n: number,
  benefit: number,
  payYears: number = Infinity,
): PremiumResult {
  const term = type === 'whole' ? Infinity : n;
  const h = Math.min(payYears, term);
  const apv = (age: number, rem: number) => {
    if (type === 'pure') return pureEndowment(b, age, rem);
    if (type === 'term') return termInsurance(b, age, rem);
    if (type === 'endowment') return termInsurance(b, age, rem) + pureEndowment(b, age, rem);
    return termInsurance(b, age, Infinity);
  };
  const apvBenefit = benefit * apv(x, term);
  const apvPremiumAnnuity = annuityDue(b, x, h);
  if (!(apvPremiumAnnuity > 0)) throw new Error('No premium can be collected at this age.');
  const premium = apvBenefit / apvPremiumAnnuity;
  const last = Math.min(Number.isFinite(term) ? term : Infinity, horizon(b.table, x));
  const reserves: { t: number; reserve: number }[] = [];
  for (let t = 0; t <= last; t++) {
    const age = x + t;
    const remTerm = Number.isFinite(term) ? term - t : Infinity;
    const remPay = Math.max(0, h - t);
    if (Number.isFinite(term) && t === term) {
      reserves.push({ t, reserve: type === 'term' ? 0 : benefit });
      break;
    }
    if (age > maxAge(b.table)) {
      reserves.push({ t, reserve: benefit });
      break;
    }
    const ben = benefit * apv(age, remTerm);
    const prem = remPay > 0 ? premium * annuityDue(b, age, remPay) : 0;
    reserves.push({ t, reserve: ben - prem });
  }
  return { premium, apvBenefit, apvPremiumAnnuity, reserves };
}

/** Joint-life status of two independent lives: kp_xy = kp_x · kp_y. */
function jointSurvival(t1: LifeTable, x: number, t2: LifeTable, y: number): number[] {
  const a = survivalVector(t1, x);
  const b = survivalVector(t2, y);
  const len = Math.max(a.length, b.length);
  const out: number[] = [];
  for (let k = 0; k < len; k++) out.push((a[k] ?? 0) * (b[k] ?? 0));
  return out;
}

export interface JointResult {
  jointAnnuity: number;
  lastAnnuity: number;
  jointInsurance: number;
  lastInsurance: number;
  ax: number;
  ay: number;
  /** Reversionary annuity to y after x dies: ä_y − ä_xy (paid in advance while y alive and x dead). */
  reversionary: number;
  jointExpectation: number;
  lastExpectation: number;
}

/** Joint-life and last-survivor values for independent lives (annual, in advance; insurance at end of year). */
export function jointLife(t1: LifeTable, x: number, t2: LifeTable, y: number, i: number, n = Infinity): JointResult {
  checkRate(i);
  const v = 1 / (1 + i);
  const s = jointSurvival(t1, x, t2, y);
  const sx = survivalVector(t1, x);
  const sy = survivalVector(t2, y);
  const N = Math.min(n, Math.max(sx.length, sy.length));
  let axy = 0;
  let ax = 0;
  let ay = 0;
  let ex = 0;
  let exy = 0;
  let ey = 0;
  for (let k = 0; k < N; k++) {
    const vk = Math.pow(v, k);
    axy += vk * (s[k] ?? 0);
    ax += vk * (sx[k] ?? 0);
    ay += vk * (sy[k] ?? 0);
    if (k >= 1) {
      exy += s[k] ?? 0;
      ex += sx[k] ?? 0;
      ey += sy[k] ?? 0;
    }
  }
  const d = i / (1 + i);
  const E = Number.isFinite(n) ? Math.pow(v, n) : 0;
  const Exy = Number.isFinite(n) ? E * (s[n] ?? 0) : 0;
  const Ex = Number.isFinite(n) ? E * (sx[n] ?? 0) : 0;
  const Ey = Number.isFinite(n) ? E * (sy[n] ?? 0) : 0;
  const lastA = ax + ay - axy;
  // Term insurance from the annuity identity A1 = 1 − d ä − nE.
  const jointInsurance = 1 - d * axy - Exy;
  const lastInsurance = 1 - d * lastA - (Ex + Ey - Exy);
  return {
    jointAnnuity: axy,
    lastAnnuity: lastA,
    jointInsurance,
    lastInsurance,
    ax,
    ay,
    reversionary: ay - axy,
    jointExpectation: exy,
    lastExpectation: ex + ey - exy,
  };
}

export interface CommutationRow {
  x: number;
  lx: number;
  dx: number;
  Dx: number;
  Nx: number;
  Cx: number;
  Mx: number;
  Sx: number;
  Rx: number;
}

/** Commutation columns D, N, C, M, S, R (radix 100,000 at the table's first age). */
export function commutation(table: LifeTable, i: number, radix = 100000): CommutationRow[] {
  checkRate(i);
  const v = 1 / (1 + i);
  const rows: CommutationRow[] = [];
  let l = radix;
  for (let k = 0; k < table.qx.length; k++) {
    const x = table.minAge + k;
    const d = l * table.qx[k];
    rows.push({ x, lx: l, dx: d, Dx: Math.pow(v, x) * l, Nx: 0, Cx: Math.pow(v, x + 1) * d, Mx: 0, Sx: 0, Rx: 0 });
    l -= d;
  }
  let N = 0;
  let M = 0;
  for (let k = rows.length - 1; k >= 0; k--) {
    N += rows[k].Dx;
    M += rows[k].Cx;
    rows[k].Nx = N;
    rows[k].Mx = M;
  }
  let S = 0;
  let R = 0;
  for (let k = rows.length - 1; k >= 0; k--) {
    S += rows[k].Nx;
    R += rows[k].Mx;
    rows[k].Sx = S;
    rows[k].Rx = R;
  }
  return rows;
}
