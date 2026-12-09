import { useMemo } from 'react';
import { useForm, useToolSwitch } from '../AppContext';
import {
  amortize,
  annuityCertain,
  cashFlowAnalytics,
  convertRate,
  immunization,
  irr,
  parseCashFlows,
  solveTvm,
  type RateKind,
  type TvmKey,
} from '../actuarial/interest';
import { LineChart } from '../components/LineChart';
import { useTheme } from '../components/theme';
import { ToolResult } from '../components/ToolResult';
import { Card, ChipRow, DataArea, Field, FieldGrid, Muted, ToolTabs } from '../components/ui';
import { fixed, pct } from '../services/format';
import type { Row } from '../services/storage';
import { attempt, int, n, p, req, Screen } from './common';

type Tool = 'convert' | 'annuity' | 'tvm' | 'amort' | 'cashflow' | 'immun';

export default function InterestScreen() {
  const [tool, setTool] = useToolSwitch<Tool>('interest', 'convert');
  return (
    <Screen title="Interest theory" subtitle="Rates, annuities certain, loans, duration, immunization">
      <ToolTabs
        tools={[
          { id: 'convert', label: 'Rate converter' },
          { id: 'annuity', label: 'Annuities certain' },
          { id: 'tvm', label: 'TVM solver' },
          { id: 'amort', label: 'Amortization' },
          { id: 'cashflow', label: 'Yield & duration' },
          { id: 'immun', label: 'Immunization' },
        ]}
        value={tool}
        onChange={setTool}
      />
      {tool === 'convert' && <Convert />}
      {tool === 'annuity' && <Annuity />}
      {tool === 'tvm' && <TvmTool />}
      {tool === 'amort' && <Amort />}
      {tool === 'cashflow' && <CashFlows />}
      {tool === 'immun' && <Immun />}
    </Screen>
  );
}

const KIND_LABELS: Record<RateKind, string> = { i: 'i (effective)', im: 'i⁽ᵐ⁾ nominal', d: 'd (discount)', dm: 'd⁽ᵐ⁾ nominal', delta: 'δ (force)' };

function Convert() {
  const [f, set] = useForm('convert', { rate: '6', kind: 'i', m: '12' });
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const m = req(n(f.m), 'm');
        const r = convertRate(req(p(f.rate), 'a rate'), f.kind as RateKind, m);
        const rows: Row[] = [
          ['Effective annual i', pct(r.i, 6)],
          [`Nominal i⁽${m}⁾`, pct(r.im, 6)],
          ['Effective discount d', pct(r.d, 6)],
          [`Nominal d⁽${m}⁾`, pct(r.dm, 6)],
          ['Force of interest δ', pct(r.delta, 6)],
          ['v = 1/(1+i)', fixed(r.v, 8)],
          [`Rate per 1/${m} year`, pct(r.im / m, 6)],
        ];
        return rows;
      }),
    [f],
  );
  return (
    <>
      <Card>
        <ChipRow options={['i', 'im', 'd', 'dm', 'delta'] as const} value={f.kind as RateKind} onChange={set('kind')} labels={KIND_LABELS} />
        <FieldGrid>
          <Field label="Rate %" value={f.rate} onChangeText={set('rate')} />
          <Field label="m (times per year)" value={f.m} onChangeText={set('m')} />
        </FieldGrid>
      </Card>
      <ToolResult screen="interest" tool="convert" title={`${f.rate}% ${KIND_LABELS[f.kind as RateKind]} equivalents`} inputs={f} rows={res} error={err} />
    </>
  );
}

function Annuity() {
  const [f, set] = useForm('annuity', { n: '10', i: '5', pmt: '1000' });
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const N = req(n(f.n), 'n');
        const i = req(p(f.i), 'the rate');
        const P = n(f.pmt) || 1;
        const a = annuityCertain(N, i);
        const rows: Row[] = [
          ['a n̄| (immediate)', fixed(a.an, 6)],
          ['ä n̄| (due)', fixed(a.aDueN, 6)],
          ['s n̄|', fixed(a.sn, 6)],
          ['s̈ n̄|', fixed(a.sDueN, 6)],
          ['ā n̄| (continuous)', fixed(a.aBar, 6)],
          ['(Ia) n̄|', fixed(a.Ia, 6)],
          ['(Da) n̄|', fixed(a.Da, 6)],
          ['vⁿ', fixed(a.vn, 8)],
          ['Perpetuity 1/i', fixed(a.perpetuity, 6)],
          [`PV of ${fixed(P, 2)} per period (immediate)`, fixed(P * a.an, 2)],
          [`FV of ${fixed(P, 2)} per period (immediate)`, fixed(P * a.sn, 2)],
        ];
        return rows;
      }),
    [f],
  );
  return (
    <>
      <Card>
        <FieldGrid>
          <Field label="Periods n" value={f.n} onChangeText={set('n')} />
          <Field label="Rate per period %" value={f.i} onChangeText={set('i')} />
          <Field label="Payment" value={f.pmt} onChangeText={set('pmt')} />
        </FieldGrid>
      </Card>
      <ToolResult screen="interest" tool="annuity" title={`Annuities certain n = ${f.n}, i = ${f.i}%`} inputs={f} rows={res} error={err} />
    </>
  );
}

const TVM_LABELS: Record<TvmKey, string> = { n: 'N', i: 'I/Y', pv: 'PV', pmt: 'PMT', fv: 'FV' };

function TvmTool() {
  const [f, set] = useForm('tvm', { solve: 'pmt', n: '360', i: '0.5', pv: '200000', pmt: '0', fv: '0', due: 'end' });
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const solve = f.solve as TvmKey;
        const vals = { n: n(f.n), i: p(f.i), pv: n(f.pv), pmt: n(f.pmt), fv: n(f.fv), due: f.due === 'begin' };
        const r = solveTvm(vals, solve);
        const out = { ...vals, [solve]: r };
        const rows: Row[] = [
          [`${TVM_LABELS[solve]} =`, solve === 'i' ? pct(r, 6) : fixed(r, solve === 'n' ? 4 : 2)],
          ['N', fixed(out.n, 4)],
          ['I/Y per period', pct(out.i, 6)],
          ['PV', fixed(out.pv, 2)],
          ['PMT', fixed(out.pmt, 2)],
          ['FV', fixed(out.fv, 2)],
          ['Annual effective (12 periods/yr)', pct(Math.pow(1 + out.i, 12) - 1, 4)],
        ];
        return rows;
      }),
    [f],
  );
  const solve = f.solve as TvmKey;
  return (
    <>
      <Card>
        <Muted>Solve for</Muted>
        <ChipRow options={['n', 'i', 'pv', 'pmt', 'fv'] as const} value={solve} onChange={set('solve')} labels={TVM_LABELS} />
        <FieldGrid>
          {solve !== 'n' && <Field label="N (periods)" value={f.n} onChangeText={set('n')} />}
          {solve !== 'i' && <Field label="I/Y % per period" value={f.i} onChangeText={set('i')} />}
          {solve !== 'pv' && <Field label="PV" value={f.pv} onChangeText={set('pv')} />}
          {solve !== 'pmt' && <Field label="PMT" value={f.pmt} onChangeText={set('pmt')} />}
          {solve !== 'fv' && <Field label="FV" value={f.fv} onChangeText={set('fv')} />}
        </FieldGrid>
        <ChipRow options={['end', 'begin'] as const} value={f.due as 'end'} onChange={set('due')} labels={{ end: 'Payments at END', begin: 'Payments at BGN' }} />
        <Muted>Calculator sign convention: money you receive is positive, money you pay is negative.</Muted>
      </Card>
      <ToolResult screen="interest" tool="tvm" title={`TVM: solve ${TVM_LABELS[solve]}`} inputs={f} rows={res} error={err} />
    </>
  );
}

function Amort() {
  const [f, set] = useForm('amort', { loan: '250000', rate: '6', years: '25', ppy: '12' });
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const ppy = int(f.ppy, 'payments per year');
        const nPay = int(String(Math.round(req(n(f.years), 'the term') * ppy)), 'the number of payments');
        const iAnnualNominal = req(p(f.rate), 'the rate');
        const r = amortize(req(n(f.loan), 'the loan amount'), iAnnualNominal / ppy, nPay);
        const rows: Row[] = [
          ['Level payment', fixed(r.payment, 2)],
          ['Number of payments', String(nPay)],
          ['Total paid', fixed(r.payment * nPay, 2)],
          ['Total interest', fixed(r.totalInterest, 2)],
          ['Interest in first payment', fixed(r.rows[0].interest, 2)],
          ['Balance after 1/2 of the term', fixed(r.rows[Math.floor(nPay / 2) - 1]?.balance ?? NaN, 2)],
          ['Effective annual rate', pct(Math.pow(1 + iAnnualNominal / ppy, ppy) - 1, 4)],
        ];
        const table = {
          headers: ['#', 'Payment', 'Interest', 'Principal', 'Balance'],
          rows: r.rows.map((x) => [String(x.k), fixed(x.payment, 2), fixed(x.interest, 2), fixed(x.principal, 2), fixed(x.balance, 2)]),
        };
        const step = Math.max(1, Math.floor(nPay / 120));
        const bal = r.rows.filter((_, k) => k % step === 0).map((x) => ({ x: x.k, y: x.balance }));
        return { rows, table, bal };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <FieldGrid>
          <Field label="Loan amount" value={f.loan} onChangeText={set('loan')} />
          <Field label="Nominal annual rate %" value={f.rate} onChangeText={set('rate')} />
          <Field label="Term (years)" value={f.years} onChangeText={set('years')} />
          <Field label="Payments per year" value={f.ppy} onChangeText={set('ppy')} />
        </FieldGrid>
      </Card>
      <ToolResult screen="interest" tool="amort" title={`Loan ${f.loan} at ${f.rate}% over ${f.years} years`} inputs={f} rows={res?.rows ?? null} error={err} table={res?.table}>
        {res && <LineChart series={[{ points: res.bal, label: 'Outstanding balance', color: c.series[0] }]} xLabel="payment #" />}
      </ToolResult>
    </>
  );
}

const CF_SAMPLE = `0,-950
1,50
2,50
3,50
4,50
5,1050`;

function CashFlows() {
  const [f, set] = useForm('cashflow', { cfs: CF_SAMPLE, i: '6' });
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const cfs = parseCashFlows(f.cfs);
        const i = req(p(f.i), 'the rate');
        const a = cashFlowAnalytics(cfs.filter((c) => c.t > 0), i);
        const npv = cfs.reduce((s, c) => s + c.amount * Math.pow(1 + i, -c.t), 0);
        const y = irr(cfs);
        const rows: Row[] = [
          ['NPV of all flows', fixed(npv, 2)],
          ['IRR (annual effective)', Number.isFinite(y) ? pct(y, 4) : 'none found'],
          ['PV of flows after time 0', fixed(a.pv, 2)],
          ['Macaulay duration', fixed(a.macaulay, 4)],
          ['Modified duration', fixed(a.modified, 4)],
          ['Convexity', fixed(a.convexity, 4)],
          ['Price change for +1% (duration + convexity)', pct(-a.modified * 0.01 + 0.5 * a.convexity * 0.0001, 4)],
        ];
        return rows;
      }),
    [f],
  );
  return (
    <>
      <Card>
        <DataArea label="Cash flows: time (years), amount" value={f.cfs} onChangeText={set('cfs')} rows={6} />
        <FieldGrid>
          <Field label="Valuation rate i %" value={f.i} onChangeText={set('i')} />
        </FieldGrid>
        <Muted>Duration and convexity use the flows after time 0 (e.g. a bond&apos;s coupons and redemption), at the valuation rate.</Muted>
      </Card>
      <ToolResult screen="interest" tool="cashflow" title={`Cash-flow analysis at ${f.i}%`} inputs={f} rows={res} error={err} />
    </>
  );
}

const IMM_A = `2,4198.10
8,5955.08`;
const IMM_L = `5,10000`;

function Immun() {
  const [f, set] = useForm('immun', { assets: IMM_A, liabs: IMM_L, i: '6' });
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const r = immunization(parseCashFlows(f.assets), parseCashFlows(f.liabs), req(p(f.i), 'the rate'));
        const yes = (b: boolean) => (b ? 'Yes ✓' : 'No ✗');
        const rows: Row[] = [
          ['PV assets', fixed(r.pvA, 2)],
          ['PV liabilities', fixed(r.pvL, 2)],
          ['Surplus', fixed(r.surplus, 2)],
          ['Modified duration A / L', `${fixed(r.durA, 4)} / ${fixed(r.durL, 4)}`],
          ['Convexity A / L', `${fixed(r.convA, 3)} / ${fixed(r.convL, 3)}`],
          ['PVs match', yes(r.pvMatch)],
          ['Durations match', yes(r.durationMatch)],
          ['Asset convexity ≥ liability', yes(r.convexityOk)],
          ['Redington immunized', yes(r.redington)],
          ...r.shifts.filter((s) => s.shift !== 0).map((s): Row => [`Surplus if rates ${s.shift > 0 ? '+' : ''}${(s.shift * 100).toFixed(1)}%`, fixed(s.surplus, 2)]),
        ];
        const pts = Array.from({ length: 41 }, (_, k) => {
          const sh = -0.03 + (0.06 * k) / 40;
          const ri = req(p(f.i), 'the rate') + sh;
          const pv = (cf: { t: number; amount: number }[]) => cf.reduce((s, x) => s + x.amount * Math.pow(1 + ri, -x.t), 0);
          return { x: ri * 100, y: pv(parseCashFlows(f.assets)) - pv(parseCashFlows(f.liabs)) };
        });
        return { rows, pts, ok: r.redington };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <DataArea label="Asset cash flows: time, amount" value={f.assets} onChangeText={set('assets')} rows={4} />
        <DataArea label="Liability cash flows: time, amount" value={f.liabs} onChangeText={set('liabs')} rows={3} />
        <FieldGrid>
          <Field label="Valuation rate i %" value={f.i} onChangeText={set('i')} />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="interest"
        tool="immun"
        title={`Redington check at ${f.i}%`}
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        tones={res ? { 'Redington immunized': res.ok ? 'up' : 'down' } : undefined}
        note="Redington: equal PVs and durations, and asset convexity at least the liabilities', protect the surplus against small parallel shifts. Matching uses a 0.5% tolerance."
      >
        {res && <LineChart series={[{ points: res.pts, label: 'Surplus vs valuation rate %', color: c.series[3] }]} xLabel="rate %" />}
      </ToolResult>
    </>
  );
}
