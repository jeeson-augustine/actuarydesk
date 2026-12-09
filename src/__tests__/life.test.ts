import { annuityDue, commutation, jointLife, netPremium, productValues, pureEndowment, termInsurance, wholeLife } from '../actuarial/life';
import { constantForceTable, deMoivreTable, lifeExpectancy, lx, parseTableCsv, SSA_FEMALE, SSA_MALE, SULT, tpx } from '../actuarial/lifetable';

// SOA Standard Ultimate Life Table at 5% (published values, e.g. SOA LTAM exam tables).
const b = { table: SULT, i: 0.05 };

describe('Standard Ultimate Life Table (SULT) at 5%', () => {
  it('l_x', () => {
    const l = lx(SULT);
    expect(l[45 - 20]).toBeCloseTo(99033.9, 1);
    expect(l[60 - 20]).toBeCloseTo(96634.1, 1);
    expect(l[65 - 20]).toBeCloseTo(94579.7, 1);
  });
  it('ä_x and A_x', () => {
    expect(annuityDue(b, 45)).toBeCloseTo(17.8162, 4);
    expect(wholeLife(b, 45)).toBeCloseTo(0.15161, 5);
    expect(annuityDue(b, 60)).toBeCloseTo(14.9041, 4);
    expect(annuityDue(b, 65)).toBeCloseTo(13.5498, 4);
    expect(wholeLife(b, 65)).toBeCloseTo(0.35477, 5);
  });
  it('A = 1 − d ä for endowments and whole life', () => {
    const d = 0.05 / 1.05;
    expect(termInsurance(b, 40, 20) + pureEndowment(b, 40, 20)).toBeCloseTo(1 - d * annuityDue(b, 40, 20), 12);
    expect(wholeLife(b, 50)).toBeCloseTo(1 - d * annuityDue(b, 50), 12);
  });
  it('m-thly UDD values', () => {
    const v = productValues(b, 65, 'whole', 0, 'mthly', 12);
    // ä^(12) = α(12) ä − β(12); at 5%: α = 1.000197, β = 0.466508
    expect(v.annuityDue).toBeCloseTo(1.000197 * 13.5498 - 0.466508, 3);
    const c = productValues(b, 65, 'whole', 0, 'continuous');
    expect(c.A).toBeCloseTo((0.05 / Math.log(1.05)) * 0.35477, 4);
  });
  it('net premium and reserves for whole life', () => {
    const r = netPremium(b, 45, 'whole', 0, 1000);
    expect(r.premium).toBeCloseTo((1000 * 0.15161) / 17.8162, 2);
    // tV = 1 − ä_{x+t} / ä_x
    expect(r.reserves[20].reserve).toBeCloseTo(1000 * (1 - annuityDue(b, 65) / annuityDue(b, 45)), 6);
    expect(r.reserves[0].reserve).toBeCloseTo(0, 8);
  });
  it('endowment reserve reaches the sum insured at maturity', () => {
    const r = netPremium(b, 40, 'endowment', 20, 100000);
    expect(r.reserves[r.reserves.length - 1]).toEqual({ t: 20, reserve: 100000 });
    expect(r.reserves[0].reserve).toBeCloseTo(0, 6);
  });
  it('commutation functions give the same annuity', () => {
    const rows = commutation(SULT, 0.05);
    const r = rows.find((x) => x.x === 45)!;
    expect(r.Nx / r.Dx).toBeCloseTo(17.8162, 4);
    expect(r.Mx / r.Dx).toBeCloseTo(0.15161, 5);
  });
});

describe('textbook laws', () => {
  it('de Moivre ω = 100: e̊_40 = 30, e_40 = 29.5, ₁₀p₄₀ = 5/6', () => {
    const t = deMoivreTable(100);
    const e = lifeExpectancy(t, 40);
    expect(e.complete).toBeCloseTo(30, 10);
    expect(e.curtate).toBeCloseTo(29.5, 10);
    expect(tpx(t, 40, 10)).toBeCloseTo(50 / 60, 12);
    expect(tpx(t, 40, 2.5)).toBeCloseTo(57.5 / 60, 12);
  });
  it('constant force: A_x = q v / (1 − p v)', () => {
    const mu = 0.04;
    const t = constantForceTable(mu);
    const i = Math.exp(0.06) - 1;
    const v = Math.exp(-0.06);
    const p = Math.exp(-mu);
    expect(wholeLife({ table: t, i }, 30)).toBeCloseTo(((1 - p) * v) / (1 - p * v), 10);
    expect(tpx(t, 30, 2.5, 'CF')).toBeCloseTo(Math.exp(-mu * 2.5), 12);
  });
});

describe('joint and last-survivor lives', () => {
  it('ä_xy + ä_x̄ȳ = ä_x + ä_y and A = 1 − d ä', () => {
    const r = jointLife(SULT, 60, SULT, 60, 0.05);
    expect(r.jointAnnuity + r.lastAnnuity).toBeCloseTo(2 * annuityDue(b, 60), 10);
    expect(r.jointInsurance).toBeCloseTo(1 - (0.05 / 1.05) * r.jointAnnuity, 12);
    expect(r.jointAnnuity).toBeLessThan(annuityDue(b, 60));
  });
});

describe('US SSA 2022 period life table (bundled data matches the published table)', () => {
  it('l_x and life expectancy as published', () => {
    const lm = lx(SSA_MALE);
    const lf = lx(SSA_FEMALE);
    expect(Math.round(lm[30])).toBe(96992);
    expect(Math.round(lm[65])).toBe(77402);
    expect(Math.round(lf[30])).toBe(98415);
    expect(Math.round(lf[65])).toBe(86231);
    expect(lifeExpectancy(SSA_MALE, 0).complete).toBeCloseTo(74.74, 2);
    expect(lifeExpectancy(SSA_MALE, 65).complete).toBeCloseTo(17.48, 2);
    expect(lifeExpectancy(SSA_FEMALE, 65).complete).toBeCloseTo(20.12, 2);
    expect(lifeExpectancy(SSA_FEMALE, 85).complete).toBeCloseTo(6.76, 2);
  });
});

describe('CSV import', () => {
  it('reads q_x and l_x tables', () => {
    const t = parseTableCsv('age,qx\n60,0.1\n61,0.2\n62,1', 'Mine');
    expect(t.minAge).toBe(60);
    expect(t.qx).toEqual([0.1, 0.2, 1]);
    const l = parseTableCsv('x,lx\n0,1000\n1,900\n2,450\n3,0', 'L');
    expect(l.qx[0]).toBeCloseTo(0.1);
    expect(l.qx[1]).toBeCloseTo(0.5);
    expect(l.qx[2]).toBeCloseTo(1);
  });
  it('rejects gaps', () => {
    expect(() => parseTableCsv('60,0.1\n62,0.2', 'x')).toThrow(/consecutive/);
  });
});
