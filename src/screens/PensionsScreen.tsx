import { useMemo } from 'react';
import { useForm, useTable, useToolSwitch } from '../AppContext';
import { lumpSumVsAnnuity, pensionValuation } from '../actuarial/pensions';
import { LineChart } from '../components/LineChart';
import { TablePicker } from '../components/TablePicker';
import { useTheme } from '../components/theme';
import { ToolResult } from '../components/ToolResult';
import { Card, ChipRow, Field, FieldGrid, Muted, ToolTabs } from '../components/ui';
import { fixed, pct } from '../services/format';
import type { Row } from '../services/storage';
import { attempt, int, n, p, req, Screen } from './common';

type Tool = 'obligation' | 'lumpsum';

export default function PensionsScreen() {
  const [tool, setTool] = useToolSwitch<Tool>('pensions', 'obligation');
  return (
    <Screen title="Pensions" subtitle="ABO, PBO, normal cost, lump sum vs annuity">
      <ToolTabs
        tools={[
          { id: 'obligation', label: 'Benefit obligations' },
          { id: 'lumpsum', label: 'Lump sum vs annuity' },
        ]}
        value={tool}
        onChange={setTool}
      />
      {tool === 'obligation' && <Obligation />}
      {tool === 'lumpsum' && <LumpSum />}
    </Screen>
  );
}

const OB_DEFAULTS = { table: 'sult', i: '5', age: '45', entry: '30', ret: '65', salary: '100000', growth: '3', accrual: '1.5', freq: '12', cola: '0' };

function Obligation() {
  const [f, set] = useForm('obligation', OB_DEFAULTS);
  const table = useTable(f.table);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const r = pensionValuation(
          { table, i: req(p(f.i), 'the discount rate') },
          {
            age: int(f.age, 'the age'),
            entryAge: int(f.entry, 'the entry age'),
            retirementAge: int(f.ret, 'the retirement age'),
            salary: req(n(f.salary), 'the salary'),
            salaryGrowth: p(f.growth) || 0,
            accrualRate: req(p(f.accrual), 'the accrual rate'),
            paymentsPerYear: Number(f.freq),
            cola: p(f.cola) || 0,
          },
        );
        const rows: Row[] = [
          ['Past / future service (years)', `${r.service} / ${r.futureService}`],
          ['Accrued benefit (current salary)', fixed(r.accruedBenefit, 2)],
          ['Projected final salary', fixed(r.finalSalary, 2)],
          ['Projected accrued benefit', fixed(r.projectedAccruedBenefit, 2)],
          [`Annuity factor at ${f.ret}`, fixed(r.annuityAtRetirement, 4)],
          ['Discount × survival to retirement', fixed(r.deferral, 6)],
          ['ABO (traditional unit credit)', fixed(r.abo, 2)],
          ['PBO (projected unit credit)', fixed(r.pbo, 2)],
          ['Normal cost (PUC)', fixed(r.normalCostPuc, 2)],
          ['Normal cost (TUC)', fixed(r.normalCostTuc, 2)],
          ['PV of all projected benefits', fixed(r.pvfb, 2)],
        ];
        return rows;
      }),
    [f, table],
  );
  return (
    <>
      <Card>
        <TablePicker value={f.table} onChange={set('table')} />
        <FieldGrid>
          <Field label="Discount rate %" value={f.i} onChangeText={set('i')} />
          <Field label="Current age" value={f.age} onChangeText={set('age')} />
          <Field label="Entry age" value={f.entry} onChangeText={set('entry')} />
          <Field label="Retirement age" value={f.ret} onChangeText={set('ret')} />
          <Field label="Current salary" value={f.salary} onChangeText={set('salary')} />
          <Field label="Salary growth %" value={f.growth} onChangeText={set('growth')} />
          <Field label="Accrual % per year of service" value={f.accrual} onChangeText={set('accrual')} />
          <Field label="Pension increase (COLA) %" value={f.cola} onChangeText={set('cola')} />
        </FieldGrid>
        <Muted>Pension paid</Muted>
        <ChipRow options={['12', '1'] as const} value={f.freq as '12'} onChange={set('freq')} labels={{ 12: 'Monthly in advance', 1: 'Yearly in advance' }} />
      </Card>
      <ToolResult
        screen="pensions"
        tool="obligation"
        title={`Final-salary pension, member aged ${f.age}`}
        inputs={f}
        rows={res}
        error={err}
        note="One member, final-salary plan: benefit = accrual × service × final salary, payable for life from retirement. Mortality is the only pre-retirement decrement. Final salary is the salary in the year before retirement."
      />
    </>
  );
}

const LS_DEFAULTS = { table: 'ssa2022m', i: '5', age: '65', pension: '24000', lump: '300000', freq: '12', cola: '0', certain: '0' };

function LumpSum() {
  const [f, set] = useForm('lumpsum', LS_DEFAULTS);
  const table = useTable(f.table);
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const i = req(p(f.i), 'the interest rate');
        const age = int(f.age, 'the age');
        const pension = req(n(f.pension), 'the pension');
        const lump = n(f.lump) || 0;
        const freq = Number(f.freq);
        const cola = p(f.cola) || 0;
        const certain = f.certain.trim() ? int(f.certain, 'the guarantee period') : 0;
        const r = lumpSumVsAnnuity({ table, i }, age, pension, lump, freq, cola, certain);
        const rows: Row[] = [
          ['Annuity factor', fixed(r.factor, 4)],
          ['Value of the pension', fixed(r.annuityValue, 2)],
          ['Lump sum ÷ value', pct(r.ratio, 1)],
          ['Lump sum ÷ annual pension', fixed(r.offeredFactor, 2)],
          ['Break-even interest rate', Number.isFinite(r.breakevenRate) ? pct(r.breakevenRate, 3) : 'none in −5%…50%'],
          ['Years of pension to equal the lump sum (no interest)', fixed(r.paybackYears, 1)],
          [`Curtate life expectancy at ${age}`, fixed(r.expectation, 2)],
        ];
        const pts = Array.from({ length: 31 }, (_, k) => {
          const rate = k * 0.003;
          return { x: rate * 100, y: lumpSumVsAnnuity({ table, i: rate }, age, pension, 0, freq, cola, certain).annuityValue };
        });
        return { rows, pts, lump, better: r.ratio >= 1 ? 'lump' : 'annuity' };
      }),
    [f, table],
  );
  return (
    <>
      <Card>
        <TablePicker value={f.table} onChange={set('table')} />
        <FieldGrid>
          <Field label="Age at retirement" value={f.age} onChangeText={set('age')} />
          <Field label="Annual pension" value={f.pension} onChangeText={set('pension')} />
          <Field label="Lump sum offered" value={f.lump} onChangeText={set('lump')} />
          <Field label="Interest rate %" value={f.i} onChangeText={set('i')} />
          <Field label="Pension increase (COLA) %" value={f.cola} onChangeText={set('cola')} />
          <Field label="Guaranteed years" value={f.certain} onChangeText={set('certain')} />
        </FieldGrid>
        <ChipRow options={['12', '1'] as const} value={f.freq as '12'} onChange={set('freq')} labels={{ 12: 'Monthly in advance', 1: 'Yearly in advance' }} />
      </Card>
      <ToolResult
        screen="pensions"
        tool="lumpsum"
        title={`Lump sum ${f.lump} vs pension ${f.pension} at ${f.age}`}
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        tones={res ? { 'Lump sum ÷ value': res.better === 'lump' ? 'up' : 'down' } : undefined}
        note="Actuarial value only: it ignores taxes, health, bequest wishes and the insurer's credit risk. Above the break-even rate the lump sum is worth more than the pension."
      >
        {res && (
          <LineChart
            series={[
              { points: res.pts, label: 'Pension value vs interest rate %', color: c.series[0] },
              { points: res.pts.map((q) => ({ x: q.x, y: res.lump })), label: 'Lump sum', color: c.series[1], dashed: true },
            ]}
            zeroLine={false}
            xLabel="rate %"
          />
        )}
      </ToolResult>
    </>
  );
}
