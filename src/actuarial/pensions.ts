/**
 * Defined-benefit pension valuation for one member (unit credit methods) and lump sum vs annuity comparisons.
 * Pre-retirement decrements are mortality only (from the chosen table); no withdrawal or early retirement.
 * ActuaryDesk – created by Jeeson Augustine, co-authored with Claude (Anthropic).
 */
import { productValues, type LifeBasis } from './life';
import { brent } from './math';
import { survivalVector } from './lifetable';

export interface PensionInput {
  age: number;
  entryAge: number;
  retirementAge: number;
  /** Current annual salary. */
  salary: number;
  /** Annual salary growth. */
  salaryGrowth: number;
  /** Benefit per year of service as a share of salary (0.015 = 1.5%). */
  accrualRate: number;
  /** Pension payment frequency (1 or 12). */
  paymentsPerYear: number;
  /** Annual pension increase in payment (COLA). */
  cola: number;
}

export interface PensionResult {
  service: number;
  futureService: number;
  /** ä_r at the payment frequency, with COLA. */
  annuityAtRetirement: number;
  /** v^{r−x} · {r−x}p_x. */
  deferral: number;
  /** Final salary at retirement (salary in the year before retirement). */
  finalSalary: number;
  accruedBenefit: number;
  projectedAccruedBenefit: number;
  /** Accumulated benefit obligation (traditional unit credit, current salary). */
  abo: number;
  /** Projected benefit obligation (projected unit credit). */
  pbo: number;
  normalCostPuc: number;
  normalCostTuc: number;
  /** Present value of the full projected benefit (all service to retirement). */
  pvfb: number;
}

/** Effective rate after a COLA g: (1 + i) / (1 + g) − 1. */
export function colaRate(i: number, g: number): number {
  return (1 + i) / (1 + g) - 1;
}

export function pensionValuation(basis: LifeBasis, p: PensionInput): PensionResult {
  const { age, entryAge, retirementAge, salary, salaryGrowth, accrualRate, paymentsPerYear, cola } = p;
  if (!(Number.isInteger(age) && Number.isInteger(entryAge) && Number.isInteger(retirementAge))) throw new Error('Ages must be whole numbers.');
  if (!(entryAge <= age && age < retirementAge)) throw new Error('Need entry age ≤ current age < retirement age.');
  if (!(salary > 0)) throw new Error('Salary must be positive.');
  const service = age - entryAge;
  const futureService = retirementAge - age;
  const ann = productValues({ table: basis.table, i: colaRate(basis.i, cola) }, retirementAge, 'whole', 0, paymentsPerYear === 1 ? 'annual' : 'mthly', paymentsPerYear).annuityDue;
  const s = survivalVector(basis.table, age);
  const surv = futureService < s.length ? s[futureService] : 0;
  const deferral = Math.pow(1 + basis.i, -futureService) * surv;
  const factor = deferral * ann;
  const finalSalary = salary * Math.pow(1 + salaryGrowth, futureService - 1);
  const accruedBenefit = accrualRate * service * salary;
  const projectedAccruedBenefit = accrualRate * service * finalSalary;
  return {
    service,
    futureService,
    annuityAtRetirement: ann,
    deferral,
    finalSalary,
    accruedBenefit,
    projectedAccruedBenefit,
    abo: accruedBenefit * factor,
    pbo: projectedAccruedBenefit * factor,
    normalCostPuc: accrualRate * finalSalary * factor,
    normalCostTuc: accrualRate * salary * factor,
    pvfb: accrualRate * (retirementAge - entryAge) * finalSalary * factor,
  };
}

export interface LumpSumResult {
  /** PV of the pension at the given rate. */
  annuityValue: number;
  /** Annuity factor (PV per 1 a year). */
  factor: number;
  /** Lump sum ÷ annual pension. */
  offeredFactor: number;
  /** Interest rate at which the lump sum equals the pension's value (NaN if none). */
  breakevenRate: number;
  /** Years of pension payments to equal the lump sum (ignoring interest). */
  paybackYears: number;
  /** Lump sum as a share of the pension's value. */
  ratio: number;
  /** Life expectancy (curtate) at that age, for context. */
  expectation: number;
}

/**
 * Value of a life annuity (m-thly in advance, optional COLA and certain period) vs a lump sum offer.
 */
export function lumpSumVsAnnuity(
  basis: LifeBasis,
  age: number,
  annualPension: number,
  lumpSum: number,
  paymentsPerYear: number,
  cola: number,
  certainYears = 0,
): LumpSumResult {
  if (!(annualPension > 0)) throw new Error('Annual pension must be positive.');
  const factorAt = (i: number) => {
    const j = colaRate(i, cola);
    const timing = paymentsPerYear === 1 ? 'annual' : 'mthly';
    if (certainYears <= 0) return productValues({ table: basis.table, i: j }, age, 'whole', 0, timing, paymentsPerYear).annuityDue;
    // Certain-and-life: ä_{n̄|}^{(m)} + n|ä_x^{(m)}
    const m = paymentsPerYear;
    const v = 1 / (1 + j);
    const dm = j === 0 ? 1 : m * (1 - Math.pow(v, 1 / m));
    const certain = j === 0 ? certainYears : (1 - Math.pow(v, certainYears)) / dm;
    const nEx = Math.pow(v, certainYears) * (survivalVector(basis.table, age)[certainYears] ?? 0);
    const later = nEx > 0 ? productValues({ table: basis.table, i: j }, age + certainYears, 'whole', 0, timing, m).annuityDue : 0;
    return certain + nEx * later;
  };
  const factor = factorAt(basis.i);
  const annuityValue = annualPension * factor;
  const target = lumpSum / annualPension;
  const breakevenRate = lumpSum > 0 ? brent((r) => factorAt(r) - target, -0.05, 0.5) : NaN;
  const s = survivalVector(basis.table, age);
  return {
    annuityValue,
    factor,
    offeredFactor: target,
    breakevenRate,
    paybackYears: lumpSum / annualPension,
    ratio: lumpSum / annuityValue,
    expectation: s.slice(1).reduce((a, b) => a + b, 0),
  };
}
