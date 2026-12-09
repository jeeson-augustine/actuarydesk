/**
 * Loss (severity) distributions in the parameterisation of Klugman, Panjer & Willmot, "Loss Models":
 * exponential(θ), lognormal(μ, σ), Pareto(α, θ) (Lomax / Pareto II), gamma(α, θ), Weibull(τ, θ).
 * Each gives cdf, pdf, moments, limited expected value E[X∧u], quantile (VaR) and TVaR,
 * plus maximum-likelihood fitting.
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import { brent, digamma, gammaP, goldenMin, lnGamma, normCdf, normInv } from './math';

export type DistName = 'exponential' | 'lognormal' | 'pareto' | 'gamma' | 'weibull';

export const DIST_LABELS: Record<DistName, string> = {
  exponential: 'Exponential',
  lognormal: 'Lognormal',
  pareto: 'Pareto',
  gamma: 'Gamma',
  weibull: 'Weibull',
};

/** Parameter names in display order. */
export const DIST_PARAMS: Record<DistName, [string, string?]> = {
  exponential: ['θ'],
  lognormal: ['μ', 'σ'],
  pareto: ['α', 'θ'],
  gamma: ['α', 'θ'],
  weibull: ['τ', 'θ'],
};

export interface Dist {
  name: DistName;
  params: number[];
  cdf(x: number): number;
  pdf(x: number): number;
  mean: number;
  /** NaN/Infinity when the moment does not exist. */
  variance: number;
  /** E[X ∧ u]. */
  lev(u: number): number;
  quantile(p: number): number;
  /** Draw from a uniform. */
  sample(u: number): number;
}

function check(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

export function makeDist(name: DistName, params: number[]): Dist {
  const [a, b] = params;
  switch (name) {
    case 'exponential': {
      const th = a;
      check(th > 0, 'θ must be positive.');
      const quantile = (p: number) => -th * Math.log1p(-p);
      return {
        name,
        params,
        cdf: (x) => (x <= 0 ? 0 : -Math.expm1(-x / th)),
        pdf: (x) => (x < 0 ? 0 : Math.exp(-x / th) / th),
        mean: th,
        variance: th * th,
        lev: (u) => (u <= 0 ? 0 : -th * Math.expm1(-u / th)),
        quantile,
        sample: quantile,
      };
    }
    case 'lognormal': {
      const mu = a;
      const s = b;
      check(Number.isFinite(mu) && s > 0, 'Need μ and σ > 0.');
      const quantile = (p: number) => Math.exp(mu + s * normInv(p));
      return {
        name,
        params,
        cdf: (x) => (x <= 0 ? 0 : normCdf((Math.log(x) - mu) / s)),
        pdf: (x) => (x <= 0 ? 0 : Math.exp(-0.5 * ((Math.log(x) - mu) / s) ** 2) / (x * s * Math.sqrt(2 * Math.PI))),
        mean: Math.exp(mu + (s * s) / 2),
        variance: Math.exp(2 * mu + s * s) * Math.expm1(s * s),
        lev: (u) => {
          if (u <= 0) return 0;
          const z = (Math.log(u) - mu) / s;
          return Math.exp(mu + (s * s) / 2) * normCdf(z - s) + u * (1 - normCdf(z));
        },
        quantile,
        sample: quantile,
      };
    }
    case 'pareto': {
      const al = a;
      const th = b;
      check(al > 0 && th > 0, 'Need α > 0 and θ > 0.');
      const quantile = (p: number) => th * (Math.pow(1 - p, -1 / al) - 1);
      return {
        name,
        params,
        cdf: (x) => (x <= 0 ? 0 : 1 - Math.pow(th / (x + th), al)),
        pdf: (x) => (x < 0 ? 0 : (al / th) * Math.pow(th / (x + th), al + 1)),
        mean: al > 1 ? th / (al - 1) : Infinity,
        variance: al > 2 ? (al * th * th) / ((al - 1) ** 2 * (al - 2)) : Infinity,
        lev: (u) => {
          if (u <= 0) return 0;
          if (Math.abs(al - 1) < 1e-12) return -th * Math.log(th / (u + th));
          return (th / (al - 1)) * (1 - Math.pow(th / (u + th), al - 1));
        },
        quantile,
        sample: quantile,
      };
    }
    case 'gamma': {
      const al = a;
      const th = b;
      check(al > 0 && th > 0, 'Need α > 0 and θ > 0.');
      const cdf = (x: number) => (x <= 0 ? 0 : gammaP(al, x / th));
      const quantile = (p: number) => {
        if (p <= 0) return 0;
        let hi = al * th * 2 + 10 * th;
        while (cdf(hi) < p) hi *= 2;
        return brent((x) => cdf(x) - p, 0, hi, 1e-12 * hi);
      };
      return {
        name,
        params,
        cdf,
        pdf: (x) => (x <= 0 ? 0 : Math.exp((al - 1) * Math.log(x) - x / th - lnGamma(al) - al * Math.log(th))),
        mean: al * th,
        variance: al * th * th,
        lev: (u) => (u <= 0 ? 0 : al * th * gammaP(al + 1, u / th) + u * (1 - gammaP(al, u / th))),
        quantile,
        sample: quantile,
      };
    }
    case 'weibull': {
      const tau = a;
      const th = b;
      check(tau > 0 && th > 0, 'Need τ > 0 and θ > 0.');
      const g1 = Math.exp(lnGamma(1 + 1 / tau));
      const g2 = Math.exp(lnGamma(1 + 2 / tau));
      const quantile = (p: number) => th * Math.pow(-Math.log1p(-p), 1 / tau);
      return {
        name,
        params,
        cdf: (x) => (x <= 0 ? 0 : -Math.expm1(-Math.pow(x / th, tau))),
        pdf: (x) => (x <= 0 ? 0 : (tau / th) * Math.pow(x / th, tau - 1) * Math.exp(-Math.pow(x / th, tau))),
        mean: th * g1,
        variance: th * th * (g2 - g1 * g1),
        lev: (u) => {
          if (u <= 0) return 0;
          const z = Math.pow(u / th, tau);
          return th * g1 * gammaP(1 + 1 / tau, z) + u * Math.exp(-z);
        },
        quantile,
        sample: quantile,
      };
    }
  }
}

/** Value at risk (quantile) and tail value at risk at level p. */
export function varTvar(d: Dist, p: number): { var: number; tvar: number } {
  check(p > 0 && p < 1, 'Confidence level must be between 0 and 100%.');
  const v = d.quantile(p);
  const tvar = Number.isFinite(d.mean) ? v + (d.mean - d.lev(v)) / (1 - p) : Infinity;
  return { var: v, tvar };
}

export interface CoverageInput {
  /** Ordinary deductible d (0 for none). */
  deductible: number;
  /** Maximum covered loss u (Infinity for none). */
  limit: number;
  /** Coinsurance share paid by the insurer (1 = 100%). */
  coinsurance: number;
  /** Uniform inflation applied to losses (0.05 = 5%). */
  inflation: number;
}

export interface CoverageResult {
  /** Expected payment per loss E[Y^L]. */
  perLoss: number;
  /** Expected payment per payment E[Y^P]. */
  perPayment: number;
  /** Probability a loss produces a payment. */
  probPayment: number;
  /** Loss elimination ratio of the deductible (before limit/coinsurance), on inflated losses. */
  ler: number;
  /** Expected ground-up loss after inflation. */
  groundUp: number;
}

/** Expected payments for a deductible, limit, coinsurance and inflation (Loss Models, chapter 8). */
export function coverage(d: Dist, c: CoverageInput): CoverageResult {
  const { deductible, limit, coinsurance, inflation } = c;
  check(deductible >= 0, 'Deductible must be 0 or more.');
  check(limit > deductible, 'The limit (maximum covered loss) must be above the deductible.');
  check(coinsurance > 0 && coinsurance <= 1, 'Coinsurance must be between 0 and 100%.');
  check(inflation > -1, 'Inflation must be above −100%.');
  const k = 1 + inflation;
  const levK = (x: number) => (Number.isFinite(x) ? k * d.lev(x / k) : k * d.mean);
  const perLoss = coinsurance * (levK(limit) - levK(deductible));
  const probPayment = 1 - d.cdf(deductible / k);
  const groundUp = k * d.mean;
  return {
    perLoss,
    perPayment: probPayment > 0 ? perLoss / probPayment : NaN,
    probPayment,
    ler: Number.isFinite(groundUp) ? levK(deductible) / groundUp : NaN,
    groundUp,
  };
}

export interface FitResult {
  name: DistName;
  params: number[];
  logLik: number;
  aic: number;
  bic: number;
  /** Kolmogorov–Smirnov statistic. */
  ks: number;
}

function logLik(d: Dist, xs: number[]): number {
  let s = 0;
  for (const x of xs) s += Math.log(d.pdf(x));
  return s;
}

function ksStat(d: Dist, xs: number[]): number {
  const s = xs.slice().sort((a, b) => a - b);
  const n = s.length;
  let D = 0;
  s.forEach((x, i) => {
    const F = d.cdf(x);
    D = Math.max(D, Math.abs((i + 1) / n - F), Math.abs(F - i / n));
  });
  return D;
}

/** Maximum-likelihood fit of one distribution to positive losses. */
export function fitMle(name: DistName, xs: number[]): FitResult {
  check(xs.length >= 3, 'Need at least 3 losses.');
  check(xs.every((x) => x > 0), 'All losses must be positive.');
  const n = xs.length;
  const mean = xs.reduce((s, x) => s + x, 0) / n;
  const logs = xs.map(Math.log);
  const meanLog = logs.reduce((s, x) => s + x, 0) / n;
  let params: number[];
  switch (name) {
    case 'exponential':
      params = [mean];
      break;
    case 'lognormal': {
      const s2 = logs.reduce((s, x) => s + (x - meanLog) ** 2, 0) / n;
      params = [meanLog, Math.sqrt(s2)];
      break;
    }
    case 'gamma': {
      const s = Math.log(mean) - meanLog;
      check(s > 0, 'Losses are all equal; gamma cannot be fitted.');
      const al = brent((a) => Math.log(a) - digamma(a) - s, 1e-6, 1e7);
      params = [al, mean / al];
      break;
    }
    case 'weibull': {
      const g = (tau: number) => {
        let sxt = 0;
        let sxtl = 0;
        for (let k = 0; k < n; k++) {
          const xt = Math.pow(xs[k] / mean, tau);
          sxt += xt;
          sxtl += xt * logs[k];
        }
        return sxtl / sxt - 1 / tau - meanLog;
      };
      const tau = brent(g, 1e-3, 100);
      check(Number.isFinite(tau), 'Weibull fit did not converge.');
      const th = Math.pow(xs.reduce((s, x) => s + Math.pow(x, tau), 0) / n, 1 / tau);
      params = [tau, th];
      break;
    }
    case 'pareto': {
      // Profile likelihood in θ: α̂(θ) = n / Σ ln(1 + x/θ).
      const alphaOf = (th: number) => n / xs.reduce((s, x) => s + Math.log1p(x / th), 0);
      const negLL = (lt: number) => {
        const th = Math.exp(lt);
        const al = alphaOf(th);
        return -(n * Math.log(al) + n * al * Math.log(th) - (al + 1) * xs.reduce((s, x) => s + Math.log(x + th), 0));
      };
      const lt = goldenMin(negLL, Math.log(mean) - 12, Math.log(mean) + 12);
      const th = Math.exp(lt);
      params = [alphaOf(th), th];
      break;
    }
  }
  const d = makeDist(name, params);
  const ll = logLik(d, xs);
  const k = params.length;
  return { name, params, logLik: ll, aic: 2 * k - 2 * ll, bic: k * Math.log(n) - 2 * ll, ks: ksStat(d, xs) };
}

/** Fit every distribution and rank by AIC (best first). Distributions that fail are left out. */
export function fitAll(xs: number[]): FitResult[] {
  const out: FitResult[] = [];
  for (const name of Object.keys(DIST_LABELS) as DistName[]) {
    try {
      const r = fitMle(name, xs);
      if (Number.isFinite(r.logLik)) out.push(r);
    } catch {
      // skip
    }
  }
  if (!out.length) throw new Error('No distribution could be fitted.');
  return out.sort((a, b) => a.aic - b.aic);
}
