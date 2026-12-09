/**
 * Credibility: limited fluctuation (classical) and greatest accuracy (Bühlmann, Bühlmann–Straub).
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import { normInv } from './math';

export type LfBasis = 'claims' | 'aggregate' | 'severity' | 'pure';

export interface LimitedFluctuation {
  /** n₀ = (z/k)². */
  n0: number;
  /** Full-credibility standard, in expected claims. */
  fullClaims: number;
  /** Same standard in exposures, when a Poisson frequency per exposure is given. */
  fullExposures: number;
  z: number;
  /** Partial credibility Z = min(1, √(n / n_full)). */
  Z: number;
  estimate: number;
}

/**
 * Classical credibility with Poisson claim counts.
 * basis: 'claims' → n₀; 'severity' → n₀·CV²; 'aggregate' / 'pure' → n₀(1 + CV²) claims.
 */
export function limitedFluctuation(opts: {
  p: number;
  k: number;
  basis: LfBasis;
  /** Coefficient of variation of claim severity. */
  cv: number;
  /** Observed number of claims. */
  observedClaims: number;
  /** Poisson claim frequency per exposure (to express the standard in exposures). */
  frequency: number;
  observed: number;
  prior: number;
}): LimitedFluctuation {
  const { p, k, basis, cv, observedClaims, frequency, observed, prior } = opts;
  if (!(p > 0 && p < 1)) throw new Error('Probability P must be between 0 and 100%.');
  if (!(k > 0)) throw new Error('Range k must be positive.');
  const z = normInv((1 + p) / 2);
  const n0 = (z / k) ** 2;
  const c2 = Number.isFinite(cv) ? cv * cv : 0;
  const fullClaims = basis === 'claims' ? n0 : basis === 'severity' ? n0 * c2 : n0 * (1 + c2);
  const Z = fullClaims > 0 ? Math.min(1, Math.sqrt(Math.max(0, observedClaims) / fullClaims)) : 1;
  return {
    n0,
    fullClaims,
    fullExposures: frequency > 0 ? fullClaims / frequency : NaN,
    z,
    Z,
    estimate: Z * observed + (1 - Z) * prior,
  };
}

export interface Buhlmann {
  k: number;
  Z: number;
  estimate: number;
}

/** Bühlmann credibility from structural parameters: k = EPV / VHM, Z = n / (n + k). */
export function buhlmann(n: number, epv: number, vhm: number, observedMean: number, mu: number): Buhlmann {
  if (!(n > 0)) throw new Error('Number of observations must be positive.');
  if (!(epv >= 0) || !(vhm >= 0)) throw new Error('EPV and VHM must be 0 or more.');
  if (vhm === 0) return { k: Infinity, Z: 0, estimate: mu };
  const k = epv / vhm;
  const Z = n / (n + k);
  return { k, Z, estimate: Z * observedMean + (1 - Z) * mu };
}

export interface BuhlmannStraubResult {
  /** Overall (exposure-weighted) mean. */
  mean: number;
  /** Credibility-weighted overall mean (used as the complement when 'balanced' is on). */
  credibilityMean: number;
  epv: number;
  vhm: number;
  k: number;
  risks: { label: string; exposure: number; mean: number; Z: number; estimate: number }[];
}

/**
 * Non-parametric empirical Bayes (Bühlmann–Straub). Rows are risks, columns are periods.
 * Exposures default to 1 per cell (then it reduces to the Bühlmann estimators).
 */
export function buhlmannStraub(values: number[][], exposures?: number[][], labels?: string[], balanced = false): BuhlmannStraubResult {
  const r = values.length;
  if (r < 2) throw new Error('Need at least two risks (rows).');
  const m = values.map((row, i) => row.map((_, j) => exposures?.[i]?.[j] ?? 1));
  const mi = m.map((row) => row.reduce((s, v) => s + v, 0));
  const total = mi.reduce((s, v) => s + v, 0);
  const means = values.map((row, i) => row.reduce((s, v, j) => s + v * m[i][j], 0) / mi[i]);
  const mean = means.reduce((s, v, i) => s + v * mi[i], 0) / total;
  let num = 0;
  let dof = 0;
  values.forEach((row, i) => {
    if (row.length < 2) return;
    row.forEach((v, j) => (num += m[i][j] * (v - means[i]) ** 2));
    dof += row.length - 1;
  });
  if (dof === 0) throw new Error('Each risk needs at least two periods.');
  const epv = num / dof;
  const between = means.reduce((s, v, i) => s + mi[i] * (v - mean) ** 2, 0);
  const denom = total - mi.reduce((s, v) => s + v * v, 0) / total;
  const vhm = Math.max(0, (between - epv * (r - 1)) / denom);
  const k = vhm > 0 ? epv / vhm : Infinity;
  const Z = mi.map((x) => (vhm > 0 ? x / (x + k) : 0));
  const zSum = Z.reduce((s, v) => s + v, 0);
  const credibilityMean = zSum > 0 ? Z.reduce((s, z, i) => s + z * means[i], 0) / zSum : mean;
  const complement = balanced ? credibilityMean : mean;
  return {
    mean,
    credibilityMean,
    epv,
    vhm,
    k,
    risks: means.map((x, i) => ({
      label: labels?.[i] ?? `Risk ${i + 1}`,
      exposure: mi[i],
      mean: x,
      Z: Z[i],
      estimate: Z[i] * x + (1 - Z[i]) * complement,
    })),
  };
}
