import { buhlmann, buhlmannStraub, limitedFluctuation } from '../actuarial/credibility';
import { coverage, fitAll, fitMle, makeDist, varTvar, type DistName } from '../actuarial/distributions';
import { digamma, rng } from '../actuarial/math';

function integrateSurvival(cdf: (x: number) => number, u: number) {
  const n = 20000;
  const h = u / n;
  let s = 0;
  for (let k = 0; k <= n; k++) s += (k === 0 || k === n ? 0.5 : 1) * (1 - cdf(k * h));
  return s * h;
}

describe('severity distributions', () => {
  it('Pareto α=3, θ=2000: E[X∧500] = 360 and LER 36%', () => {
    const d = makeDist('pareto', [3, 2000]);
    expect(d.lev(500)).toBeCloseTo(360, 8);
    const c = coverage(d, { deductible: 500, limit: Infinity, coinsurance: 1, inflation: 0 });
    expect(c.ler).toBeCloseTo(0.36, 10);
    expect(c.perLoss).toBeCloseTo(640, 8);
    expect(c.perPayment).toBeCloseTo(640 / 0.512, 8); // S(500) = (2000/2500)^3
  });
  it('Pareto VaR and TVaR closed forms', () => {
    const d = makeDist('pareto', [3, 2000]);
    const r = varTvar(d, 0.99);
    const v = 2000 * (Math.pow(0.01, -1 / 3) - 1);
    expect(r.var).toBeCloseTo(v, 8);
    expect(r.tvar).toBeCloseTo(v + (v + 2000) / 2, 6);
  });
  it('exponential with 10% inflation and a 500 deductible (memoryless)', () => {
    const d = makeDist('exponential', [1000]);
    const c = coverage(d, { deductible: 500, limit: Infinity, coinsurance: 1, inflation: 0.1 });
    expect(c.perLoss).toBeCloseTo(1100 * Math.exp(-500 / 1100), 8);
    expect(c.perPayment).toBeCloseTo(1100, 8);
  });
  it('lognormal VaR and TVaR', () => {
    const d = makeDist('lognormal', [7, 2]);
    const r = varTvar(d, 0.99);
    expect(r.var).toBeCloseTo(Math.exp(7 + 2 * 2.326347874), 2);
    // TVaR = E[X] Φ(σ − z_p) / (1 − p)
    const tv = (Math.exp(7 + 2) * 0.5 * (1 + erf((2 - 2.326347874) / Math.SQRT2))) / 0.01;
    expect(r.tvar / tv).toBeCloseTo(1, 6);
  });
  it.each<[DistName, number[]]>([
    ['gamma', [2.5, 400]],
    ['weibull', [0.7, 900]],
    ['lognormal', [6, 1.1]],
  ])('%s limited expected value equals ∫ S(x) dx', (name, params) => {
    const d = makeDist(name, params);
    expect(d.lev(1500) / integrateSurvival(d.cdf, 1500)).toBeCloseTo(1, 5);
    expect(d.cdf(d.quantile(0.9))).toBeCloseTo(0.9, 9);
  });
  it('limit and coinsurance', () => {
    const d = makeDist('exponential', [1000]);
    const c = coverage(d, { deductible: 100, limit: 2000, coinsurance: 0.8, inflation: 0 });
    expect(c.perLoss).toBeCloseTo(0.8 * 1000 * (Math.exp(-0.1) - Math.exp(-2)), 8);
  });
});

function erf(x: number) {
  // Abramowitz–Stegun 7.1.26 is too coarse; use series via normal cdf from math through relation.
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const y = 1 - t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? y : -y;
}

describe('maximum likelihood', () => {
  const u = rng(42);
  const sample = Array.from({ length: 4000 }, () => makeDist('gamma', [2, 500]).quantile(Math.min(0.999999, u() + 1e-9)));
  it('exponential and lognormal closed forms', () => {
    const xs = [100, 200, 400, 800];
    expect(fitMle('exponential', xs).params[0]).toBeCloseTo(375, 10);
    const ln = fitMle('lognormal', xs);
    const logs = xs.map(Math.log);
    const m = logs.reduce((a, b) => a + b) / 4;
    expect(ln.params[0]).toBeCloseTo(m, 10);
    expect(ln.params[1]).toBeCloseTo(Math.sqrt(logs.reduce((a, b) => a + (b - m) ** 2, 0) / 4), 10);
  });
  it('gamma MLE satisfies the score equations', () => {
    const r = fitMle('gamma', sample);
    const [a, th] = r.params;
    const mean = sample.reduce((s, x) => s + x, 0) / sample.length;
    const ml = sample.reduce((s, x) => s + Math.log(x), 0) / sample.length;
    expect(a * th).toBeCloseTo(mean, 6);
    expect(Math.log(a) - digamma(a)).toBeCloseTo(Math.log(mean) - ml, 8);
    expect(a).toBeGreaterThan(1.8);
    expect(a).toBeLessThan(2.2);
  });
  it('ranks gamma ahead of the others on gamma data', () => {
    const ranked = fitAll(sample);
    expect(['gamma', 'weibull']).toContain(ranked[0].name);
    expect(ranked.length).toBe(5);
  });
  it('Pareto MLE recovers parameters', () => {
    const v = rng(7);
    const d = makeDist('pareto', [3, 1000]);
    const xs = Array.from({ length: 5000 }, () => d.sample(v()));
    const r = fitMle('pareto', xs);
    expect(r.params[0]).toBeGreaterThan(2.5);
    expect(r.params[0]).toBeLessThan(3.6);
  });
});

describe('credibility', () => {
  it('limited fluctuation standard 1,082 claims (P = 90%, k = 5%)', () => {
    const r = limitedFluctuation({ p: 0.9, k: 0.05, basis: 'claims', cv: 0, observedClaims: 270.55, frequency: 0.1, observed: 0, prior: 0 });
    expect(r.n0).toBeCloseTo(1082.217, 2);
    expect(r.fullExposures).toBeCloseTo(10822.17, 1);
    expect(r.Z).toBeCloseTo(0.5, 4);
    const agg = limitedFluctuation({ p: 0.9, k: 0.05, basis: 'aggregate', cv: 2, observedClaims: 100, frequency: 0, observed: 0, prior: 0 });
    expect(agg.fullClaims).toBeCloseTo(5 * 1082.217, 1);
  });
  it('Bühlmann', () => {
    const r = buhlmann(5, 8, 2, 12, 10);
    expect(r.k).toBe(4);
    expect(r.Z).toBeCloseTo(5 / 9, 12);
    expect(r.estimate).toBeCloseTo(10 + (5 / 9) * 2, 12);
  });
  it('empirical Bühlmann (equal exposures)', () => {
    const r = buhlmannStraub([
      [1, 3],
      [5, 7],
    ]);
    expect(r.epv).toBeCloseTo(2, 12);
    expect(r.vhm).toBeCloseTo(7, 12);
    expect(r.risks[0].Z).toBeCloseTo(2 / (2 + 2 / 7), 12);
  });
  it('Bühlmann–Straub with exposures', () => {
    const x = [
      [10, 12, 14],
      [20, 18, 22],
      [5, 8, 6],
    ];
    const m = [
      [100, 120, 110],
      [50, 60, 40],
      [200, 210, 190],
    ];
    const r = buhlmannStraub(x, m);
    // Hand calculation of the estimators.
    const mi = m.map((row) => row.reduce((a, b) => a + b));
    const means = x.map((row, i) => row.reduce((s, v, j) => s + v * m[i][j], 0) / mi[i]);
    const tot = mi.reduce((a, b) => a + b);
    const mean = means.reduce((s, v, i) => s + v * mi[i], 0) / tot;
    let v = 0;
    x.forEach((row, i) => row.forEach((val, j) => (v += m[i][j] * (val - means[i]) ** 2)));
    v /= 6;
    const a = (means.reduce((s, mm, i) => s + mi[i] * (mm - mean) ** 2, 0) - 2 * v) / (tot - mi.reduce((s, q) => s + q * q, 0) / tot);
    expect(r.epv).toBeCloseTo(v, 10);
    expect(r.vhm).toBeCloseTo(a, 10);
    expect(r.risks[1].Z).toBeCloseTo(mi[1] / (mi[1] + v / a), 10);
  });
});
