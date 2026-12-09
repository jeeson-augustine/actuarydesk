import { bornhuetterFerguson, capeCod, chainLadder, mack, parseTriangle, TAYLOR_ASHE_INCREMENTAL } from '../actuarial/reserving';

// Reference: Mack (1993), "Distribution-free calculation of the standard error of chain ladder reserve estimates",
// ASTIN Bulletin 23(2); the same figures are reproduced by the R ChainLadder package (MackChainLadder(GenIns)).
const tri = parseTriangle(TAYLOR_ASHE_INCREMENTAL, true).cumulative;

describe('chain ladder on Taylor–Ashe', () => {
  const cl = chainLadder(tri);
  it('development factors', () => {
    const expected = [3.4906, 1.7473, 1.4574, 1.1739, 1.1038, 1.0863, 1.0539, 1.0766, 1.0177];
    cl.factors.forEach((f, j) => expect(f).toBeCloseTo(expected[j], 4));
  });
  it('reserves by origin and in total', () => {
    const expected = [0, 94634, 469511, 709638, 984889, 1419459, 2177641, 3920301, 4278972, 4625811];
    cl.reserve.forEach((r, i) => expect(Math.abs(r - expected[i])).toBeLessThan(1));
    expect(Math.abs(cl.totalReserve - 18680856)).toBeLessThan(1);
  });
});

describe('Mack standard errors on Taylor–Ashe', () => {
  const m = mack(tri);
  it('per-origin standard errors', () => {
    const expected = [0, 75535, 121699, 133549, 261406, 411010, 558317, 875328, 971258, 1363155];
    m.se.forEach((s, i) => expect(Math.abs(s - expected[i])).toBeLessThan(1.5));
  });
  it('total standard error', () => {
    expect(Math.abs(m.totalSe - 2447095)).toBeLessThan(2);
  });
});

describe('Bornhuetter–Ferguson and Cape Cod', () => {
  // Small hand-checkable triangle.
  const t = [
    [100, 150, 165],
    [110, 165],
    [120],
  ];
  const premium = [200, 220, 240];
  it('BF with a 75% ELR', () => {
    const cl = chainLadder(t);
    expect(cl.factors[0]).toBeCloseTo(315 / 210, 10);
    expect(cl.factors[1]).toBeCloseTo(1.1, 10);
    const r = bornhuetterFerguson(t, premium, 0.75);
    // origin 3: CDF = 1.5 × 1.1 = 1.65, unreported = 240 × 0.75 × (1 − 1/1.65)
    expect(r.reserve[2]).toBeCloseTo(180 * (1 - 1 / 1.65), 8);
    expect(r.reserve[1]).toBeCloseTo(165 * (1 - 1 / 1.1), 8);
    expect(r.reserve[0]).toBeCloseTo(0, 10);
  });
  it('Cape Cod ELR = Σ latest / Σ used-up premium', () => {
    const r = capeCod(t, premium);
    const used = 200 + 220 / 1.1 + 240 / 1.65;
    expect(r.capeCodElr).toBeCloseTo((165 + 165 + 120) / used, 10);
  });
  it('parses labelled rows and incremental data', () => {
    const p = parseTriangle('AY,0,1,2\n2021,100,50,15\n2022,110,55\n2023,120', true);
    expect(p.origins).toEqual(['2021', '2022', '2023']);
    expect(p.cumulative).toEqual(t);
  });
});
