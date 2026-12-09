/**
 * Aggregate losses (collective risk model) and ruin theory.
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import { brent, rng } from './math';
import type { Dist } from './distributions';

export type Frequency = { kind: 'poisson'; lambda: number } | { kind: 'negbin'; r: number; beta: number };

export function frequencyMoments(f: Frequency): { mean: number; variance: number } {
  if (f.kind === 'poisson') return { mean: f.lambda, variance: f.lambda };
  return { mean: f.r * f.beta, variance: f.r * f.beta * (1 + f.beta) };
}

function samplePoisson(lambda: number, u: () => number): number {
  if (lambda < 30) {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= u();
    } while (p > L);
    return k - 1;
  }
  // Split large means into chunks to keep the multiplication method stable.
  let total = 0;
  let rest = lambda;
  while (rest > 0) {
    const part = Math.min(rest, 25);
    total += samplePoisson(part, u);
    rest -= part;
  }
  return total;
}

function sampleGamma(shape: number, u: () => number): number {
  // Marsaglia–Tsang, with the boost for shape < 1.
  if (shape < 1) return sampleGamma(shape + 1, u) * Math.pow(u(), 1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      const u1 = u() || 1e-300;
      const u2 = u();
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const uu = u();
    if (uu < 1 - 0.0331 * x ** 4 || Math.log(uu) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function sampleFrequency(f: Frequency, u: () => number): number {
  if (f.kind === 'poisson') return samplePoisson(f.lambda, u);
  // Negative binomial = Poisson with a gamma(r, β) mean.
  return samplePoisson(sampleGamma(f.r, u) * f.beta, u);
}

export interface AggregateResult {
  mean: number;
  sd: number;
  /** Exact moments of S from the compound formulas (NaN when a deductible or limit is set). */
  exactMean: number;
  exactSd: number;
  var: number;
  tvar: number;
  probExceed: number;
  /** Stop-loss premium E[(S − d)+] at the threshold. */
  stopLoss: number;
  /** Sorted simulated totals (for the chart). */
  percentiles: { p: number; value: number }[];
  sims: number;
}

/** Monte Carlo of S = X₁ + … + X_N with optional per-loss deductible and limit. */
export function simulateAggregate(opts: {
  freq: Frequency;
  sev: Dist;
  sims: number;
  seed: number;
  level: number;
  threshold: number;
  deductible?: number;
  limit?: number;
}): AggregateResult {
  const { freq, sev, sims, seed, level, threshold } = opts;
  const ded = opts.deductible ?? 0;
  const lim = opts.limit ?? Infinity;
  if (!(sims >= 100 && sims <= 1_000_000)) throw new Error('Simulations must be between 100 and 1,000,000.');
  if (!(level > 0 && level < 1)) throw new Error('Confidence level must be between 0 and 100%.');
  const fm = frequencyMoments(freq);
  if (!(fm.mean > 0)) throw new Error('Expected claim count must be positive.');
  const u = rng(seed);
  const s = new Float64Array(sims);
  for (let k = 0; k < sims; k++) {
    const n = sampleFrequency(freq, u);
    let tot = 0;
    for (let j = 0; j < n; j++) {
      const x = sev.sample(u());
      tot += Math.max(0, Math.min(x, lim) - ded);
    }
    s[k] = tot;
  }
  s.sort();
  let sum = 0;
  let sum2 = 0;
  let exceed = 0;
  let stop = 0;
  for (let k = 0; k < sims; k++) {
    sum += s[k];
    sum2 += s[k] * s[k];
    if (s[k] > threshold) exceed++;
    stop += Math.max(0, s[k] - threshold);
  }
  const mean = sum / sims;
  const sd = Math.sqrt(Math.max(0, sum2 / sims - mean * mean) * (sims / (sims - 1)));
  const idx = Math.min(sims - 1, Math.ceil(level * sims) - 1);
  const v = s[idx];
  let tail = 0;
  for (let k = idx + 1; k < sims; k++) tail += s[k];
  const tvar = idx + 1 < sims ? tail / (sims - idx - 1) : v;
  const layered = ded > 0 || Number.isFinite(lim);
  return {
    mean,
    sd,
    exactMean: layered ? NaN : fm.mean * sev.mean,
    exactSd: layered ? NaN : Math.sqrt(fm.mean * sev.variance + fm.variance * sev.mean * sev.mean),
    var: v,
    tvar,
    probExceed: exceed / sims,
    stopLoss: stop / sims,
    percentiles: Array.from({ length: 99 }, (_, i) => ({ p: (i + 1) / 100, value: s[Math.min(sims - 1, Math.floor(((i + 1) / 100) * sims))] })),
    sims,
  };
}

export interface RuinResult {
  /** Adjustment coefficient R. */
  R: number;
  /** Lundberg upper bound e^{−Ru}. */
  lundberg: number;
  /** Exact infinite-time ruin probability (exponential claims only). */
  exact: number | null;
  /** Premium rate c = (1 + θ) λ E[X]. */
  premiumRate: number;
  /** Simulated finite-horizon ruin probability, if requested. */
  finite?: { horizon: number; prob: number; sims: number };
}

/**
 * Cramér–Lundberg model: Poisson(λ) claims, premium rate (1 + θ) λ E[X], initial surplus u.
 * Adjustment coefficient from λ + cR = λ M_X(R); exponential and gamma severities have an MGF.
 */
export function ruin(opts: {
  u: number;
  theta: number;
  lambda: number;
  sev: Dist;
  horizon?: number;
  sims?: number;
  seed?: number;
}): RuinResult {
  const { u, theta, lambda, sev } = opts;
  if (!(theta > 0)) throw new Error('Premium loading θ must be positive (otherwise ruin is certain).');
  if (!(lambda > 0)) throw new Error('Claim rate λ must be positive.');
  if (!(u >= 0)) throw new Error('Initial surplus must be 0 or more.');
  const mu = sev.mean;
  const c = (1 + theta) * lambda * mu;
  let R = NaN;
  let exact: number | null = null;
  if (sev.name === 'exponential') {
    const th = sev.params[0];
    R = theta / ((1 + theta) * th);
    exact = Math.exp(-R * u) / (1 + theta);
  } else if (sev.name === 'gamma') {
    const [al, th] = sev.params;
    // 1 + (1+θ) μ R = (1 − θ_s R)^{−α}, R in (0, 1/θ_s)
    const f = (r: number) => Math.pow(1 - th * r, -al) - 1 - (1 + theta) * mu * r;
    R = brent(f, 1e-12 / th, (1 - 1e-12) / th);
  }
  const res: RuinResult = { R, lundberg: Number.isFinite(R) ? Math.exp(-R * u) : NaN, exact, premiumRate: c };
  if (opts.horizon && opts.horizon > 0) {
    const sims = opts.sims ?? 10000;
    const rnd = rng(opts.seed ?? 1);
    let ruined = 0;
    for (let k = 0; k < sims; k++) {
      let t = 0;
      let claims = 0;
      for (;;) {
        t += -Math.log(1 - rnd()) / lambda;
        if (t > opts.horizon) break;
        claims += sev.sample(rnd());
        if (u + c * t - claims < 0) {
          ruined++;
          break;
        }
      }
    }
    res.finite = { horizon: opts.horizon, prob: ruined / sims, sims };
  }
  return res;
}
