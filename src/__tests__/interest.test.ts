import { amortize, annuityCertain, cashFlowAnalytics, convertRate, immunization, irr, parseCashFlows, solveTvm } from '../actuarial/interest';

describe('rate conversions', () => {
  it('12% effective', () => {
    const r = convertRate(0.12, 'i', 12);
    expect(r.im).toBeCloseTo(0.113866, 6);
    expect(r.d).toBeCloseTo(0.107143, 6);
    expect(r.delta).toBeCloseTo(0.113329, 6);
    expect(r.dm).toBeCloseTo(0.112795, 6);
  });
  it('round trips', () => {
    for (const k of ['im', 'd', 'dm', 'delta'] as const) {
      const r = convertRate(0.08, 'i', 4);
      const back = convertRate(k === 'im' ? r.im : k === 'dm' ? r.dm : k === 'd' ? r.d : r.delta, k, 4);
      expect(back.i).toBeCloseTo(0.08, 12);
    }
  });
});

describe('annuities certain at 5%, n = 10', () => {
  const a = annuityCertain(10, 0.05);
  it('standard table values', () => {
    expect(a.an).toBeCloseTo(7.721735, 6);
    expect(a.aDueN).toBeCloseTo(8.107822, 6);
    expect(a.sn).toBeCloseTo(12.577893, 6);
    expect(a.Ia).toBeCloseTo(39.373783, 5);
    expect(a.Da).toBeCloseTo((10 - 7.721735) / 0.05, 5);
  });
});

describe('TVM solver (calculator sign convention)', () => {
  it('30-year mortgage payment', () => {
    const pmt = solveTvm({ n: 360, i: 0.005, pv: 200000, fv: 0, due: false }, 'pmt');
    expect(pmt).toBeCloseTo(-1199.10, 2);
  });
  it('solves the rate, N, PV and FV back', () => {
    expect(solveTvm({ n: 360, pv: 200000, pmt: -1199.101050, fv: 0, due: false }, 'i')).toBeCloseTo(0.005, 8);
    expect(solveTvm({ i: 0.005, pv: 200000, pmt: -1199.101050, fv: 0, due: false }, 'n')).toBeCloseTo(360, 4);
    expect(solveTvm({ n: 10, i: 0.05, pmt: 0, fv: -1000, due: false }, 'pv')).toBeCloseTo(613.913254, 5);
    expect(solveTvm({ n: 10, i: 0.05, pv: 0, pmt: -100, due: true }, 'fv')).toBeCloseTo(1320.678716, 5);
  });
});

describe('amortization', () => {
  it('balances to zero and splits interest', () => {
    const r = amortize(10000, 0.01, 12);
    expect(r.payment).toBeCloseTo(888.4879, 4);
    expect(r.rows[0].interest).toBeCloseTo(100, 8);
    expect(r.rows[11].balance).toBeCloseTo(0, 6);
    expect(r.totalInterest).toBeCloseTo(12 * r.payment - 10000, 6);
  });
});

describe('duration, convexity, IRR', () => {
  it('par bond Macaulay duration = ä_n at the yield', () => {
    const cfs = parseCashFlows('t,cf\n1,5\n2,5\n3,5\n4,5\n5,5\n6,5\n7,5\n8,5\n9,5\n10,105');
    const r = cashFlowAnalytics(cfs, 0.05);
    expect(r.pv).toBeCloseTo(100, 10);
    expect(r.macaulay).toBeCloseTo(8.107822, 6);
    expect(r.modified).toBeCloseTo(8.107822 / 1.05, 6);
    expect(irr([{ t: 0, amount: -100 }, ...cfs])).toBeCloseTo(0.05, 10);
  });
  it('zero-coupon convexity = n(n+1)/(1+i)²', () => {
    const r = cashFlowAnalytics([{ t: 10, amount: 1 }], 0.05);
    expect(r.convexity).toBeCloseTo(110 / 1.05 ** 2, 10);
  });
});

describe('Redington immunization', () => {
  it('a barbell matched on PV and duration is immunized', () => {
    const i = 0.06;
    const L = [{ t: 5, amount: 1000 }];
    // Solve A2, A8: PV and Macaulay duration equal to the liability.
    const pvL = 1000 * 1.06 ** -5;
    // x v^2 + y v^8 = pvL ; 2 x v^2 + 8 y v^8 = 5 pvL
    const y = (3 * pvL) / 6 / 1.06 ** -8;
    const x = (pvL - y * 1.06 ** -8) / 1.06 ** -2;
    const r = immunization([{ t: 2, amount: x }, { t: 8, amount: y }], L, i);
    expect(r.pvMatch && r.durationMatch && r.convexityOk && r.redington).toBe(true);
    r.shifts.forEach((s) => expect(s.surplus).toBeGreaterThanOrEqual(-1e-9));
  });
});
