/**
 * Exam-prep worked examples, written for ActuaryDesk in the style of actuarial exam questions
 * (original questions, not copied from any exam). Each one opens the matching calculator with its inputs,
 * and the unit tests recompute every answer with the app's own engine.
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import type { TabId } from '../AppContext';
import { convertRate, cashFlowAnalytics, solveTvm } from '../actuarial/interest';
import { annuityDue, jointLife, netPremium, wholeLife } from '../actuarial/life';
import { SULT, tpx } from '../actuarial/lifetable';
import { buhlmann, limitedFluctuation } from '../actuarial/credibility';
import { coverage, makeDist } from '../actuarial/distributions';
import { mack, parseTriangle, TAYLOR_ASHE_INCREMENTAL } from '../actuarial/reserving';
import { ruin } from '../actuarial/risk';
import { pensionValuation } from '../actuarial/pensions';

export interface Example {
  id: string;
  topic: string;
  title: string;
  question: string;
  steps: string[];
  /** The answer as shown to the user. */
  answer: string;
  /** Recomputes the answer with the engine (used by tests). */
  check: () => number;
  /** The number in `answer`, to the shown precision. */
  expected: number;
  tolerance: number;
  open: { screen: TabId; tool: string; inputs: Record<string, string> };
}

const sult5 = { table: SULT, i: 0.05 };

export const EXAMPLES: Example[] = [
  {
    id: 'wl-premium',
    topic: 'Life contingencies',
    title: 'Whole life net premium',
    question:
      'A life aged 45 buys a whole life policy paying 100,000 at the end of the year of death. Premiums are level, annual, payable for life. Using the Standard Ultimate Life Table at 5%, find the net annual premium.',
    steps: ['P = 100,000 · A₄₅ / ä₄₅', 'A₄₅ = 0.15161 and ä₄₅ = 17.8162 (SULT, 5%)', 'P = 15,161 / 17.8162 ≈ 850.97'],
    answer: '850.97',
    check: () => netPremium(sult5, 45, 'whole', 0, 100000).premium,
    expected: 850.97,
    tolerance: 0.01,
    open: { screen: 'life', tool: 'premium', inputs: { table: 'sult', x: '45', i: '5', type: 'whole', term: '20', benefit: '100000', pay: '' } },
  },
  {
    id: 'wl-reserve',
    topic: 'Life contingencies',
    title: 'Reserve after 20 years',
    question: 'For the policy above, find the net premium reserve at the start of year 21 (the insured is then 65).',
    steps: ['For whole life with premiums for life: ₜV = S (1 − äₓ₊ₜ / äₓ)', '₂₀V = 100,000 (1 − 13.5498 / 17.8162)', '₂₀V ≈ 23,946.86'],
    answer: '23,946.86',
    check: () => 100000 * (1 - annuityDue(sult5, 65) / annuityDue(sult5, 45)),
    expected: 23946.86,
    tolerance: 0.005,
    open: { screen: 'life', tool: 'premium', inputs: { table: 'sult', x: '45', i: '5', type: 'whole', term: '20', benefit: '100000', pay: '' } },
  },
  {
    id: 'survival',
    topic: 'Life contingencies',
    title: 'Probability of survival',
    question: 'Using the SULT, find the probability that a life aged 60 survives to age 80.',
    steps: ['₂₀p₆₀ = l₈₀ / l₆₀', 'l₈₀ = 75,657.2 and l₆₀ = 96,634.1', '₂₀p₆₀ ≈ 0.78292'],
    answer: '0.78292',
    check: () => tpx(SULT, 60, 20),
    expected: 0.78292,
    tolerance: 0.000005,
    open: { screen: 'life', tool: 'survival', inputs: { table: 'sult', x: '60', t: '20', u: '5', frac: 'UDD' } },
  },
  {
    id: 'joint',
    topic: 'Life contingencies',
    title: 'Last-survivor annuity',
    question: 'Two independent lives are both 65 and subject to the SULT. At 5%, find the APV of an annuity-due of 1 a year paid while at least one is alive.',
    steps: ['ä₆₅:₆₅ (last survivor) = ä₆₅ + ä₆₅ − ä₆₅:₆₅ (joint)', 'Joint annuity uses ₖp₆₅ · ₖp₆₅', 'ä₆₅:₆₅ (joint) = 11.6831, so the last-survivor annuity = 2 × 13.5498 − 11.6831 ≈ 15.4165'],
    answer: '15.4165',
    check: () => jointLife(SULT, 65, SULT, 65, 0.05).lastAnnuity,
    expected: 15.4165,
    tolerance: 0.00005,
    open: { screen: 'life', tool: 'joint', inputs: { table: 'sult', x: '65', table2: 'sult', y: '65', i: '5', term: '' } },
  },
  {
    id: 'convert',
    topic: 'Interest theory',
    title: 'Nominal to effective',
    question: 'A rate is 8% compounded quarterly. Find the annual effective rate and the force of interest.',
    steps: ['i = (1 + 0.08/4)⁴ − 1 = 8.2432%', 'δ = 4 ln(1.02) = 7.9210%'],
    answer: 'i = 8.2432%',
    check: () => convertRate(0.08, 'im', 4).i * 100,
    expected: 8.2432,
    tolerance: 0.00005,
    open: { screen: 'interest', tool: 'convert', inputs: { rate: '8', kind: 'im', m: '4' } },
  },
  {
    id: 'mortgage',
    topic: 'Interest theory',
    title: 'Mortgage payment',
    question: 'A 200,000 loan is repaid by level monthly payments over 30 years at 6% compounded monthly. Find the payment.',
    steps: ['j = 0.5% a month, n = 360', 'PMT = 200,000 / a₃₆₀ at 0.5%', 'PMT ≈ 1,199.10'],
    answer: '1,199.10',
    check: () => -solveTvm({ n: 360, i: 0.005, pv: 200000, fv: 0, due: false }, 'pmt'),
    expected: 1199.1,
    tolerance: 0.005,
    open: { screen: 'interest', tool: 'tvm', inputs: { solve: 'pmt', n: '360', i: '0.5', pv: '200000', pmt: '0', fv: '0', due: 'end' } },
  },
  {
    id: 'duration',
    topic: 'Interest theory',
    title: 'Macaulay duration of a bond',
    question: 'A 5-year bond pays annual coupons of 5 per 100 face. Find its Macaulay duration at a 6% yield.',
    steps: ['D = Σ t · vᵗ · CFₜ / Σ vᵗ · CFₜ', 'Price = 95.788', 'D ≈ 4.5347 years'],
    answer: '4.5347',
    check: () =>
      cashFlowAnalytics(
        [1, 2, 3, 4, 5].map((t) => ({ t, amount: t === 5 ? 105 : 5 })),
        0.06,
      ).macaulay,
    expected: 4.5347,
    tolerance: 0.00005,
    open: { screen: 'interest', tool: 'cashflow', inputs: { cfs: '1,5\n2,5\n3,5\n4,5\n5,105', i: '6' } },
  },
  {
    id: 'mack',
    topic: 'Reserving',
    title: 'Chain ladder and Mack on Taylor–Ashe',
    question: 'Using the Taylor–Ashe paid triangle, find the chain-ladder reserve and its Mack standard error.',
    steps: ['Volume-weighted factors, no tail', 'Reserve = Σ (ultimate − latest) = 18,680,856', 'Mack SE (total) = 2,447,095, a CV of 13.1%'],
    answer: 'SE 2,447,095',
    check: () => mack(parseTriangle(TAYLOR_ASHE_INCREMENTAL, true).cumulative).totalSe,
    expected: 2447095,
    tolerance: 2,
    open: { screen: 'reserving', tool: 'chainladder', inputs: { tri: TAYLOR_ASHE_INCREMENTAL, kind: 'incremental', tail: '1', avg: 'volume' } },
  },
  {
    id: 'deductible',
    topic: 'Pricing',
    title: 'Deductible on a Pareto',
    question: 'Losses follow a Pareto with α = 3 and θ = 2,000. A policy has an ordinary deductible of 500. Find the expected payment per payment.',
    steps: ['E[X] = θ/(α−1) = 1,000; E[X∧500] = 1,000 (1 − (2000/2500)²) = 360', 'Per loss = 1,000 − 360 = 640; S(500) = 0.8³ = 0.512', 'Per payment = 640 / 0.512 = 1,250'],
    answer: '1,250',
    check: () => coverage(makeDist('pareto', [3, 2000]), { deductible: 500, limit: Infinity, coinsurance: 1, inflation: 0 }).perPayment,
    expected: 1250,
    tolerance: 1e-6,
    open: { screen: 'pricing', tool: 'layer', inputs: { dist: 'pareto', p1: '3', p2: '2000', ded: '500', lim: '', coins: '100', infl: '0', freq: '', expense: '0', fixedExp: '0' } },
  },
  {
    id: 'lf',
    topic: 'Credibility',
    title: 'Full credibility standard',
    question: 'Claim counts are Poisson. How many expected claims give full credibility if the observed count should be within 5% of its mean with probability 90%?',
    steps: ['z = Φ⁻¹(0.95) = 1.6449', 'n₀ = (1.6449 / 0.05)²', 'n₀ ≈ 1,082.2 claims'],
    answer: '1,082.2',
    check: () => limitedFluctuation({ p: 0.9, k: 0.05, basis: 'claims', cv: 0, observedClaims: 0, frequency: 0, observed: 0, prior: 0 }).n0,
    expected: 1082.2,
    tolerance: 0.05,
    open: { screen: 'pricing', tool: 'cred', inputs: { mode: 'lf', P: '90', k: '5', basis: 'claims', cv: '0', claims: '400', freq: '0.05', obs: '520', prior: '450' } },
  },
  {
    id: 'buhlmann',
    topic: 'Credibility',
    title: 'Bühlmann premium',
    question: 'For a risk class, EPV = 8,000 and VHM = 1,200; the overall mean is 450. A policyholder averaged 520 over 5 years. Find the Bühlmann credibility premium.',
    steps: ['k = 8,000 / 1,200 = 6.667', 'Z = 5 / (5 + 6.667) = 0.4286', 'Premium = 0.4286 × 520 + 0.5714 × 450 = 480.0'],
    answer: '480.0',
    check: () => buhlmann(5, 8000, 1200, 520, 450).estimate,
    expected: 480,
    tolerance: 0.05,
    open: { screen: 'pricing', tool: 'cred', inputs: { mode: 'b', n: '5', epv: '8000', vhm: '1200', mean: '520', mu: '450' } },
  },
  {
    id: 'ruin',
    topic: 'Risk',
    title: 'Ruin with exponential claims',
    question: 'Claims are exponential with mean 1,000, arrive as a Poisson process, and the premium loading is 20%. Find the probability of ultimate ruin with initial surplus 5,000.',
    steps: ['R = θ / ((1+θ) μ) = 0.2 / 1,200', 'ψ(u) = e^(−Ru) / (1+θ)', 'ψ(5,000) = e^(−0.8333) / 1.2 ≈ 0.3622'],
    answer: '0.3622',
    check: () => ruin({ u: 5000, theta: 0.2, lambda: 1, sev: makeDist('exponential', [1000]) }).exact as number,
    expected: 0.3622,
    tolerance: 0.00005,
    open: { screen: 'pricing', tool: 'ruin', inputs: { dist: 'exponential', p1: '1000', p2: '1000', u: '5000', theta: '20', lambda: '100', horizon: '0', sims: '5000' } },
  },
  {
    id: 'pbo',
    topic: 'Pensions',
    title: 'Projected benefit obligation',
    question:
      'A member aged 45 joined at 30 and retires at 65. Salary is 100,000 and grows 3% a year; the plan pays 1.5% of final salary per year of service, yearly in advance for life. Using the SULT at 5% and mortality as the only decrement, find the PBO.',
    steps: [
      'Final salary = 100,000 × 1.03¹⁹ = 175,351',
      'Projected accrued benefit = 1.5% × 15 × 175,351 = 39,454',
      'PBO = 39,454 × v²⁰ ₂₀p₄₅ × ä₆₅ = 39,454 × 0.35994 × 13.5498 ≈ 192,420',
    ],
    answer: '192,420',
    check: () =>
      pensionValuation(sult5, { age: 45, entryAge: 30, retirementAge: 65, salary: 100000, salaryGrowth: 0.03, accrualRate: 0.015, paymentsPerYear: 1, cola: 0 }).pbo,
    expected: 192420,
    tolerance: 1,
    open: { screen: 'pensions', tool: 'obligation', inputs: { table: 'sult', i: '5', age: '45', entry: '30', ret: '65', salary: '100000', growth: '3', accrual: '1.5', freq: '1', cola: '0' } },
  },
  {
    id: 'insurance',
    topic: 'Life contingencies',
    title: 'Whole life insurance APV',
    question: 'Find 1,000 A₆₅ under the SULT at 5%.',
    steps: ['A₆₅ = 1 − d ä₆₅', 'd = 0.05/1.05, ä₆₅ = 13.5498', '1,000 A₆₅ ≈ 354.77'],
    answer: '354.77',
    check: () => 1000 * wholeLife(sult5, 65),
    expected: 354.77,
    tolerance: 0.005,
    open: { screen: 'life', tool: 'apv', inputs: { table: 'sult', x: '65', i: '5', type: 'whole', term: '20', timing: 'annual', m: '12', benefit: '1000' } },
  },
];
