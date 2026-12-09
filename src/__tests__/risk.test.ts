import { makeDist } from '../actuarial/distributions';
import { colaRate, lumpSumVsAnnuity, pensionValuation } from '../actuarial/pensions';
import { annuityDue, productValues } from '../actuarial/life';
import { SULT } from '../actuarial/lifetable';
import { ruin, simulateAggregate } from '../actuarial/risk';

describe('aggregate losses', () => {
  it('compound Poisson–exponential matches its moments', () => {
    const r = simulateAggregate({ freq: { kind: 'poisson', lambda: 2 }, sev: makeDist('exponential', [1000]), sims: 100000, seed: 3, level: 0.99, threshold: 5000 });
    expect(r.exactMean).toBe(2000);
    expect(r.exactSd).toBeCloseTo(2000, 8);
    expect(r.mean / 2000).toBeCloseTo(1, 1);
    expect(r.sd / 2000).toBeCloseTo(1, 1);
    expect(r.tvar).toBeGreaterThan(r.var);
  });
  it('negative binomial frequency variance', () => {
    const r = simulateAggregate({ freq: { kind: 'negbin', r: 2, beta: 1.5 }, sev: makeDist('exponential', [100]), sims: 100000, seed: 5, level: 0.95, threshold: 0 });
    // Var S = E[N] Var X + Var N E[X]² = 3·10⁴ + 7.5·10⁴
    expect(r.exactSd).toBeCloseTo(Math.sqrt(105000), 6);
    expect(r.sd / Math.sqrt(105000)).toBeCloseTo(1, 1);
    expect(r.mean / 300).toBeCloseTo(1, 1);
  });
});

describe('ruin theory', () => {
  it('exponential claims: ψ(u) = e^{−θu/((1+θ)μ)} / (1+θ)', () => {
    const r = ruin({ u: 1000, theta: 0.25, lambda: 1, sev: makeDist('exponential', [1000]) });
    expect(r.R).toBeCloseTo(0.0002, 12);
    expect(r.exact).toBeCloseTo(0.8 * Math.exp(-0.2), 12);
    expect(r.lundberg).toBeCloseTo(Math.exp(-0.2), 12);
  });
  it('gamma with α = 1 gives the exponential adjustment coefficient', () => {
    const r = ruin({ u: 0, theta: 0.25, lambda: 1, sev: makeDist('gamma', [1, 1000]) });
    expect(r.R).toBeCloseTo(0.0002, 9);
  });
  it('finite-horizon simulation is below the infinite-time probability', () => {
    const r = ruin({ u: 1000, theta: 0.25, lambda: 1, sev: makeDist('exponential', [1000]), horizon: 200, sims: 4000, seed: 2 });
    expect(r.finite!.prob).toBeLessThanOrEqual(r.exact! + 0.03);
    expect(r.finite!.prob).toBeGreaterThan(0.4);
  });
});

describe('pensions', () => {
  const basis = { table: SULT, i: 0.05 };
  const input = { age: 45, entryAge: 30, retirementAge: 65, salary: 100000, salaryGrowth: 0.03, accrualRate: 0.015, paymentsPerYear: 1, cola: 0 };
  it('unit credit obligations', () => {
    const r = pensionValuation(basis, input);
    const deferral = 1.05 ** -20 * (94579.7 / 99033.9);
    expect(r.deferral).toBeCloseTo(deferral, 6);
    expect(r.annuityAtRetirement).toBeCloseTo(13.5498, 4);
    expect(r.abo).toBeCloseTo(0.015 * 15 * 100000 * deferral * 13.5498, -1);
    expect(r.pbo / r.abo).toBeCloseTo(1.03 ** 19, 10);
    expect(r.normalCostPuc * 15).toBeCloseTo(r.pbo, 6);
    expect(r.pvfb).toBeCloseTo((r.pbo * 35) / 15, 6);
  });
  it('COLA uses (1+i)/(1+g) − 1', () => {
    expect(colaRate(0.05, 0.02)).toBeCloseTo(1.05 / 1.02 - 1, 15);
  });
  it('lump sum break-even rate reproduces the lump sum', () => {
    const r = lumpSumVsAnnuity(basis, 65, 12000, 150000, 12, 0, 0);
    const f = productValues({ table: SULT, i: r.breakevenRate }, 65, 'whole', 0, 'mthly', 12).annuityDue;
    expect(f * 12000).toBeCloseTo(150000, 4);
    expect(r.factor).toBeCloseTo(productValues(basis, 65, 'whole', 0, 'mthly', 12).annuityDue, 12);
  });
  it('certain-and-life ≥ life annuity', () => {
    const a = lumpSumVsAnnuity(basis, 65, 1, 0, 1, 0, 10);
    expect(a.factor).toBeGreaterThan(annuityDue(basis, 65));
  });
});
