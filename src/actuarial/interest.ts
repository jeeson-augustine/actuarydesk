/**
 * Interest theory: rate conversions, annuities certain, time-value-of-money solver, loan amortization,
 * cash-flow yields, duration, convexity and Redington immunization.
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import { brent } from './math';

export type RateKind = 'i' | 'im' | 'd' | 'dm' | 'delta';

export interface RateSet {
  i: number;
  d: number;
  delta: number;
  v: number;
  /** i^(m) and d^(m) for the requested m. */
  im: number;
  dm: number;
}

/** Convert any rate (annual effective i, nominal i^(m), discount d, nominal d^(m), force δ) to all the others. */
export function convertRate(value: number, kind: RateKind, m = 12): RateSet {
  if (!(m > 0)) throw new Error('m must be positive.');
  let i: number;
  switch (kind) {
    case 'i':
      i = value;
      break;
    case 'im':
      i = Math.pow(1 + value / m, m) - 1;
      break;
    case 'd':
      if (value >= 1) throw new Error('d must be below 100%.');
      i = 1 / (1 - value) - 1;
      break;
    case 'dm':
      if (value >= m) throw new Error('d^(m) must be below m.');
      i = Math.pow(1 - value / m, -m) - 1;
      break;
    case 'delta':
      i = Math.expm1(value);
      break;
  }
  if (!(i > -1)) throw new Error('Rate must give 1 + i > 0.');
  return {
    i,
    d: i / (1 + i),
    delta: Math.log1p(i),
    v: 1 / (1 + i),
    im: m * (Math.pow(1 + i, 1 / m) - 1),
    dm: m * (1 - Math.pow(1 + i, -1 / m)),
  };
}

export interface AnnuityCertain {
  an: number;
  aDueN: number;
  sn: number;
  sDueN: number;
  /** Continuous a-bar. */
  aBar: number;
  /** Increasing annuity-immediate (Ia)_n and decreasing (Da)_n. */
  Ia: number;
  Da: number;
  /** Perpetuity-immediate 1/i (Infinity when i ≤ 0). */
  perpetuity: number;
  vn: number;
}

/** Annuities certain for n periods at rate i per period. */
export function annuityCertain(n: number, i: number): AnnuityCertain {
  if (!(n >= 0)) throw new Error('n must be zero or more.');
  if (!(i > -1)) throw new Error('Rate must be above −100%.');
  const v = 1 / (1 + i);
  const vn = Math.pow(v, n);
  const an = i === 0 ? n : (1 - vn) / i;
  const d = i / (1 + i);
  const aDueN = i === 0 ? n : (1 - vn) / d;
  const sn = an * Math.pow(1 + i, n);
  const sDueN = aDueN * Math.pow(1 + i, n);
  const dl = Math.log1p(i);
  const aBar = i === 0 ? n : (1 - vn) / dl;
  const Ia = i === 0 ? (n * (n + 1)) / 2 : (aDueN - n * vn) / i;
  const Da = i === 0 ? (n * (n + 1)) / 2 : (n - an) / i;
  return { an, aDueN, sn, sDueN, aBar, Ia, Da, perpetuity: i > 0 ? 1 / i : Infinity, vn };
}

export type TvmKey = 'n' | 'i' | 'pv' | 'pmt' | 'fv';

export interface Tvm {
  n: number;
  /** Rate per period. */
  i: number;
  pv: number;
  pmt: number;
  fv: number;
  /** Payments at the start of each period. */
  due: boolean;
}

/** Calculator sign convention: PV(1+i)^n + PMT·(1+i·due)·s_n + FV = 0. */
function tvmResidual(t: Tvm): number {
  const { n, i, pv, pmt, fv, due } = t;
  const g = Math.pow(1 + i, n);
  const s = i === 0 ? n : (g - 1) / i;
  return pv * g + pmt * (due ? 1 + i : 1) * s + fv;
}

/** Solve the missing value of a financial-calculator TVM problem (BA II Plus / HP-12C sign convention). */
export function solveTvm(t: Omit<Tvm, TvmKey> & Partial<Tvm>, solveFor: TvmKey): number {
  const base: Tvm = { n: NaN, i: NaN, pv: NaN, pmt: NaN, fv: NaN, ...t };
  for (const k of ['n', 'i', 'pv', 'pmt', 'fv'] as TvmKey[]) {
    if (k !== solveFor && !Number.isFinite(base[k])) throw new Error(`Enter ${k.toUpperCase()}.`);
  }
  const { n, i, pv, pmt, fv, due } = base;
  const g = Math.pow(1 + i, n);
  const s = i === 0 ? n : (g - 1) / i;
  const k = due ? 1 + i : 1;
  switch (solveFor) {
    case 'pv':
      return -(pmt * k * s + fv) / g;
    case 'fv':
      return -(pv * g + pmt * k * s);
    case 'pmt':
      if (s === 0) throw new Error('N must be positive.');
      return -(pv * g + fv) / (k * s);
    case 'n': {
      if (i === 0) {
        if (pmt === 0) throw new Error('No solution: rate and payment are both zero.');
        return -(pv + fv) / pmt;
      }
      // (pv + pmt·k/i) g = pmt·k/i − fv
      const a = pmt * k / i;
      const ratio = (a - fv) / (pv + a);
      if (!(ratio > 0)) throw new Error('No solution for N with these values.');
      return Math.log(ratio) / Math.log1p(i);
    }
    case 'i': {
      if (!(n > 0)) throw new Error('N must be positive.');
      const f = (r: number) => tvmResidual({ ...base, i: r });
      // Scan for a sign change from −99% to 1000% per period.
      const grid = [-0.99, -0.5, -0.1, -1e-6, 1e-6, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10];
      for (let j = 0; j < grid.length - 1; j++) {
        const r = brent(f, grid[j], grid[j + 1]);
        if (Number.isFinite(r)) return Math.abs(r) < 1e-9 ? 0 : r;
      }
      if (Math.abs(f(0)) < 1e-9 * (Math.abs(pv) + Math.abs(fv) + Math.abs(pmt) * n)) return 0;
      throw new Error('No interest rate solves this (check the signs: money in is negative, money out positive).');
    }
  }
}

export interface AmortRow {
  k: number;
  payment: number;
  interest: number;
  principal: number;
  balance: number;
}

/** Level-payment loan amortization (payments at the end of each period). */
export function amortize(loan: number, ratePerPeriod: number, n: number): { payment: number; rows: AmortRow[]; totalInterest: number } {
  if (!(loan > 0)) throw new Error('Loan amount must be positive.');
  if (!(Number.isInteger(n) && n > 0)) throw new Error('Number of payments must be a whole number.');
  const i = ratePerPeriod;
  const payment = i === 0 ? loan / n : loan / annuityCertain(n, i).an;
  const rows: AmortRow[] = [];
  let bal = loan;
  let totalInterest = 0;
  for (let k = 1; k <= n; k++) {
    const interest = bal * i;
    const principal = payment - interest;
    bal -= principal;
    if (k === n) bal = Math.abs(bal) < 1e-6 * loan ? 0 : bal;
    totalInterest += interest;
    rows.push({ k, payment, interest, principal, balance: bal });
  }
  return { payment, rows, totalInterest };
}

export interface CashFlow {
  t: number;
  amount: number;
}

/** Parse "time, amount" lines. */
export function parseCashFlows(text: string): CashFlow[] {
  const out: CashFlow[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cells = line.split(/[\t,;\s]+/).filter(Boolean);
    if (cells.length < 2) throw new Error(`Each line needs a time and an amount: "${line}".`);
    const t = Number(cells[0]);
    const amount = Number(cells[1].replace(/_/g, ''));
    if (!Number.isFinite(t) || !Number.isFinite(amount)) {
      if (out.length === 0 && !Number.isFinite(t)) continue; // header
      throw new Error(`Cannot read "${line}".`);
    }
    out.push({ t, amount });
  }
  if (!out.length) throw new Error('Enter at least one cash flow.');
  return out;
}

export function presentValue(cfs: CashFlow[], i: number): number {
  return cfs.reduce((s, c) => s + c.amount * Math.pow(1 + i, -c.t), 0);
}

export interface CashFlowAnalytics {
  pv: number;
  macaulay: number;
  modified: number;
  /** Convexity −(1/P) d²P/di² … expressed as (1/P) d²P/di². */
  convexity: number;
  /** Macaulay convexity Σ t² v^t CF / P (in time², at force δ). */
  macaulayConvexity: number;
}

/** PV, Macaulay and modified duration and convexity at annual effective rate i. */
export function cashFlowAnalytics(cfs: CashFlow[], i: number): CashFlowAnalytics {
  let pv = 0;
  let t1 = 0;
  let t2 = 0;
  let c2 = 0;
  for (const { t, amount } of cfs) {
    const disc = amount * Math.pow(1 + i, -t);
    pv += disc;
    t1 += t * disc;
    t2 += t * t * disc;
    c2 += t * (t + 1) * disc;
  }
  if (pv === 0) throw new Error('Present value is zero, so duration is undefined.');
  const macaulay = t1 / pv;
  return {
    pv,
    macaulay,
    modified: macaulay / (1 + i),
    convexity: c2 / (pv * (1 + i) * (1 + i)),
    macaulayConvexity: t2 / pv,
  };
}

/** Internal rate of return (annual effective); NaN if none is found between −99% and 1000%. */
export function irr(cfs: CashFlow[]): number {
  const f = (r: number) => presentValue(cfs, r);
  const grid = [-0.99, -0.5, -0.2, -0.05, 0, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
  for (let j = 0; j < grid.length - 1; j++) {
    const r = brent(f, grid[j], grid[j + 1]);
    if (Number.isFinite(r)) return r;
  }
  return NaN;
}

export interface ImmunizationCheck {
  pvA: number;
  pvL: number;
  surplus: number;
  durA: number;
  durL: number;
  convA: number;
  convL: number;
  /** PV match within tolerance. */
  pvMatch: boolean;
  durationMatch: boolean;
  convexityOk: boolean;
  redington: boolean;
  /** Surplus after parallel shifts of the yield (in rate points). */
  shifts: { shift: number; surplus: number }[];
}

/** Redington immunization: PV(A) = PV(L), modified durations equal, convexity of assets ≥ liabilities. */
export function immunization(assets: CashFlow[], liabilities: CashFlow[], i: number, tol = 0.005): ImmunizationCheck {
  const A = cashFlowAnalytics(assets, i);
  const L = cashFlowAnalytics(liabilities, i);
  const pvMatch = Math.abs(A.pv - L.pv) <= tol * Math.abs(L.pv);
  const durationMatch = Math.abs(A.modified - L.modified) <= tol * Math.max(1, Math.abs(L.modified));
  const convexityOk = A.convexity >= L.convexity - 1e-12;
  const shifts = [-0.02, -0.01, -0.005, 0, 0.005, 0.01, 0.02].map((s) => ({
    shift: s,
    surplus: presentValue(assets, i + s) - presentValue(liabilities, i + s),
  }));
  return {
    pvA: A.pv,
    pvL: L.pv,
    surplus: A.pv - L.pv,
    durA: A.modified,
    durL: L.modified,
    convA: A.convexity,
    convL: L.convexity,
    pvMatch,
    durationMatch,
    convexityOk,
    redington: pvMatch && durationMatch && convexityOk,
    shifts,
  };
}
