import { useMemo } from 'react';
import { useForm, useTable, useToolSwitch } from '../AppContext';
import { commutation, jointLife, netPremium, productValues, type BenefitType, type Timing } from '../actuarial/life';
import { deferredQ, lifeExpectancy, lx, maxAge, q, tpx, type FractionalAssumption } from '../actuarial/lifetable';
import { LineChart } from '../components/LineChart';
import { TablePicker } from '../components/TablePicker';
import { useTheme } from '../components/theme';
import { ToolResult } from '../components/ToolResult';
import { Card, ChipRow, Field, FieldGrid, Muted, ToolTabs } from '../components/ui';
import { fixed, fmt } from '../services/format';
import type { Row } from '../services/storage';
import { attempt, int, n, p, req, Screen } from './common';

type Tool = 'survival' | 'apv' | 'premium' | 'joint' | 'commutation';

export default function LifeScreen() {
  const [tool, setTool] = useToolSwitch<Tool>('life', 'survival');
  return (
    <Screen title="Life contingencies" subtitle="Survival, insurances, annuities, premiums, reserves">
      <ToolTabs
        tools={[
          { id: 'survival', label: 'Survival' },
          { id: 'apv', label: 'Insurance & annuity' },
          { id: 'premium', label: 'Premium & reserve' },
          { id: 'joint', label: 'Joint life' },
          { id: 'commutation', label: 'Commutation' },
        ]}
        value={tool}
        onChange={setTool}
      />
      {tool === 'survival' && <Survival />}
      {tool === 'apv' && <Apv />}
      {tool === 'premium' && <Premium />}
      {tool === 'joint' && <Joint />}
      {tool === 'commutation' && <Commutation />}
    </Screen>
  );
}

const TYPES = ['whole', 'term', 'endowment', 'pure'] as const;
const TYPE_LABELS = { whole: 'Whole life', term: 'Term', endowment: 'Endowment', pure: 'Pure endowment' };

const SURV_DEFAULTS = { table: 'sult', x: '50', t: '10', u: '5', frac: 'UDD' };

function Survival() {
  const [f, set] = useForm('survival', SURV_DEFAULTS);
  const table = useTable(f.table);
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const x = int(f.x, 'the age');
        const t = req(n(f.t), 't');
        const u = req(n(f.u), 'u');
        const frac = f.frac as FractionalAssumption;
        q(table, x);
        const l = lx(table);
        const lAt = (a: number) => (a - table.minAge < l.length ? l[a - table.minAge] : 0);
        const tp = tpx(table, x, t, frac);
        const e = lifeExpectancy(table, x);
        const en = lifeExpectancy(table, x, t);
        const rows: Row[] = [
          [`${fmt(t)}p${x}`, fixed(tp, 6)],
          [`${fmt(t)}q${x}`, fixed(1 - tp, 6)],
          [`${fmt(t)}|${fmt(u)}q${x}`, fixed(deferredQ(table, x, t, u, frac), 6)],
          [`q${x}`, fixed(q(table, x), 6)],
          [`l${x}`, fixed(lAt(x), 1)],
          [`l${x + Math.floor(t)}`, fixed(lAt(x + Math.floor(t)), 1)],
          [`Curtate e${x}`, fixed(e.curtate, 4)],
          [`Complete e̊${x}`, fixed(e.complete, 4)],
          [`Temporary e̊${x}:${fmt(t)} (whole t)`, fixed(en.complete, 4)],
        ];
        const pts = [];
        for (let k = 0; k <= maxAge(table) - x + 1; k++) pts.push({ x: x + k, y: tpx(table, x, k) });
        return { rows, pts };
      }),
    [f, table],
  );
  return (
    <>
      <Card>
        <TablePicker value={f.table} onChange={set('table')} />
        <FieldGrid>
          <Field label="Age x" value={f.x} onChangeText={set('x')} />
          <Field label="Years t" value={f.t} onChangeText={set('t')} />
          <Field label="Deferred-death window u" value={f.u} onChangeText={set('u')} />
        </FieldGrid>
        <Muted>Fractional ages</Muted>
        <ChipRow options={['UDD', 'CF'] as const} value={f.frac as 'UDD'} onChange={set('frac')} labels={{ UDD: 'Uniform deaths (UDD)', CF: 'Constant force' }} />
        <Muted>{table.source}</Muted>
      </Card>
      <ToolResult screen="life" tool="survival" title={`Survival from age ${f.x} · ${table.name}`} inputs={f} rows={res?.rows ?? null} error={err}>
        {res && <LineChart series={[{ points: res.pts, label: `Probability of surviving from age ${f.x}`, color: c.series[0] }]} zeroLine={false} xLabel="age" />}
      </ToolResult>
    </>
  );
}

const APV_DEFAULTS = { table: 'sult', x: '45', i: '5', type: 'whole', term: '20', timing: 'annual', m: '12', benefit: '100000' };

function Apv() {
  const [f, set] = useForm('apv', APV_DEFAULTS);
  const table = useTable(f.table);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const x = int(f.x, 'the age');
        const i = req(p(f.i), 'the interest rate');
        const type = f.type as BenefitType;
        const term = type === 'whole' ? 0 : int(f.term, 'the term');
        const m = f.timing === 'mthly' ? int(f.m, 'm') : 12;
        const v = productValues({ table, i }, x, type, term, f.timing as Timing, m);
        const B = n(f.benefit) || 1;
        const sub = type === 'whole' ? 'x' : `x:${term}`;
        const label = f.timing === 'annual' ? '' : f.timing === 'mthly' ? `(${m})` : '‾';
        const rows: Row[] = [
          [`${TYPE_LABELS[type]} APV per 1 (A${label}${sub})`, fixed(v.A, 6)],
          [`APV of ${fmt(B, 2)} benefit`, fixed(B * v.A, 2)],
          [`Annuity-due ä${label}${sub}`, fixed(v.annuityDue, 6)],
          [`Annuity-immediate a${label}${sub}`, fixed(v.annuityImmediate, 6)],
        ];
        if (type !== 'whole') rows.push([`Pure endowment ${term}E${x}`, fixed(v.E, 6)]);
        rows.push(['Level annual premium (per 1, net)', fixed(v.A / v.annuityDue, 6)]);
        rows.push([`Net premium for ${fmt(B, 2)}`, fixed((B * v.A) / v.annuityDue, 2)]);
        return rows;
      }),
    [f, table],
  );
  return (
    <>
      <Card>
        <TablePicker value={f.table} onChange={set('table')} />
        <ChipRow options={TYPES} value={f.type as BenefitType} onChange={set('type')} labels={TYPE_LABELS} />
        <FieldGrid>
          <Field label="Age x" value={f.x} onChangeText={set('x')} />
          <Field label="Interest i %" value={f.i} onChangeText={set('i')} />
          {f.type !== 'whole' && <Field label="Term n (years)" value={f.term} onChangeText={set('term')} />}
          <Field label="Benefit" value={f.benefit} onChangeText={set('benefit')} />
          {f.timing === 'mthly' && <Field label="Payments per year m" value={f.m} onChangeText={set('m')} />}
        </FieldGrid>
        <Muted>Timing</Muted>
        <ChipRow
          options={['annual', 'mthly', 'continuous'] as const}
          value={f.timing as Timing}
          onChange={set('timing')}
          labels={{ annual: 'Annual', mthly: 'm-thly', continuous: 'Continuous' }}
        />
      </Card>
      <ToolResult
        screen="life"
        tool="apv"
        title={`${TYPE_LABELS[f.type as BenefitType]} age ${f.x} at ${f.i}% · ${table.name}`}
        inputs={f}
        rows={res}
        error={err}
        note="Insurance pays at the end of the year (or 1/m-year) of death; continuous pays at death. m-thly and continuous values use UDD from the annual table. The premium uses an annuity of the same frequency as the benefit timing."
      />
    </>
  );
}

const PREM_DEFAULTS = { table: 'sult', x: '40', i: '5', type: 'endowment', term: '25', benefit: '100000', pay: '' };

function Premium() {
  const [f, set] = useForm('premium', PREM_DEFAULTS);
  const table = useTable(f.table);
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const x = int(f.x, 'the age');
        const i = req(p(f.i), 'the interest rate');
        const type = f.type as BenefitType;
        const term = type === 'whole' ? 0 : int(f.term, 'the term');
        const B = req(n(f.benefit), 'the benefit');
        const pay = f.pay.trim() ? int(f.pay, 'the premium term') : Infinity;
        const r = netPremium({ table, i }, x, type, term, B, pay);
        const rows: Row[] = [
          ['Net annual premium', fixed(r.premium, 2)],
          ['Monthly equivalent (÷ 12)', fixed(r.premium / 12, 2)],
          ['APV of benefits', fixed(r.apvBenefit, 2)],
          ['Premium annuity ä', fixed(r.apvPremiumAnnuity, 6)],
        ];
        const at = (t: number) => r.reserves.find((v) => v.t === t);
        for (const t of [5, 10, 20]) {
          const v = at(t);
          if (v) rows.push([`Reserve ${t}V`, fixed(v.reserve, 2)]);
        }
        const table2 = { headers: ['t', 'Age', 'Reserve tV'], rows: r.reserves.map((v) => [String(v.t), String(x + v.t), fixed(v.reserve, 2)]) };
        return { rows, pts: r.reserves.map((v) => ({ x: v.t, y: v.reserve })), table: table2 };
      }),
    [f, table],
  );
  return (
    <>
      <Card>
        <TablePicker value={f.table} onChange={set('table')} />
        <ChipRow options={TYPES} value={f.type as BenefitType} onChange={set('type')} labels={TYPE_LABELS} />
        <FieldGrid>
          <Field label="Age x" value={f.x} onChangeText={set('x')} />
          <Field label="Interest i %" value={f.i} onChangeText={set('i')} />
          {f.type !== 'whole' && <Field label="Term n (years)" value={f.term} onChangeText={set('term')} />}
          <Field label="Sum insured" value={f.benefit} onChangeText={set('benefit')} />
          <Field label="Premiums for (years, blank = full term)" value={f.pay} onChangeText={set('pay')} placeholder="full term" />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="life"
        tool="premium"
        title={`${TYPE_LABELS[f.type as BenefitType]} premium age ${f.x} · ${f.i}%`}
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        table={res?.table}
        note="Equivalence principle, annual premiums in advance, benefit at the end of the year of death; reserves are prospective net premium reserves at the start of each policy year (before the premium)."
      >
        {res && <LineChart series={[{ points: res.pts, label: 'Reserve by policy year', color: c.series[1] }]} xLabel="policy year" />}
      </ToolResult>
    </>
  );
}

const JOINT_DEFAULTS = { table: 'ssa2022m', x: '65', table2: 'ssa2022f', y: '62', i: '4', term: '' };

function Joint() {
  const [f, set] = useForm('joint', JOINT_DEFAULTS);
  const t1 = useTable(f.table);
  const t2 = useTable(f.table2);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const x = int(f.x, 'age x');
        const y = int(f.y, 'age y');
        const i = req(p(f.i), 'the interest rate');
        const term = f.term.trim() ? int(f.term, 'the term') : Infinity;
        const r = jointLife(t1, x, t2, y, i, term);
        const rows: Row[] = [
          ['ä x (first life)', fixed(r.ax, 6)],
          ['ä y (second life)', fixed(r.ay, 6)],
          ['Joint-life annuity ä xy', fixed(r.jointAnnuity, 6)],
          ['Last-survivor annuity ä x̄ȳ', fixed(r.lastAnnuity, 6)],
          ['Reversionary annuity to y after x (ä y − ä xy)', fixed(r.reversionary, 6)],
          ['Joint-life insurance A xy', fixed(r.jointInsurance, 6)],
          ['Last-survivor insurance A x̄ȳ', fixed(r.lastInsurance, 6)],
          ['Curtate e xy (first death)', fixed(r.jointExpectation, 3)],
          ['Curtate e x̄ȳ (second death)', fixed(r.lastExpectation, 3)],
        ];
        return rows;
      }),
    [f, t1, t2],
  );
  return (
    <>
      <Card>
        <TablePicker value={f.table} onChange={set('table')} label="Table for life x" />
        <TablePicker value={f.table2} onChange={set('table2')} label="Table for life y" />
        <FieldGrid>
          <Field label="Age x" value={f.x} onChangeText={set('x')} />
          <Field label="Age y" value={f.y} onChangeText={set('y')} />
          <Field label="Interest i %" value={f.i} onChangeText={set('i')} />
          <Field label="Term (blank = for life)" value={f.term} onChangeText={set('term')} placeholder="for life" />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="life"
        tool="joint"
        title={`Joint life ${f.x} & ${f.y} at ${f.i}%`}
        inputs={f}
        rows={res}
        error={err}
        note="Independent lives. Annuities paid yearly in advance; insurances pay at the end of the year of the first (joint) or second (last-survivor) death."
      />
    </>
  );
}

const COMM_DEFAULTS = { table: 'sult', i: '5', from: '20', to: '100' };

function Commutation() {
  const [f, set] = useForm('commutation', COMM_DEFAULTS);
  const table = useTable(f.table);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const i = req(p(f.i), 'the interest rate');
        const from = int(f.from, 'the first age');
        const to = int(f.to, 'the last age');
        const all = commutation(table, i);
        const rows = all.filter((r) => r.x >= from && r.x <= to);
        if (!rows.length) throw new Error(`${table.name} covers ages ${table.minAge}–${maxAge(table)}.`);
        const fm = (v: number) => (v >= 1e5 ? v.toExponential(5) : fixed(v, 4));
        const t = {
          headers: ['x', 'l x', 'd x', 'D x', 'N x', 'C x', 'M x', 'S x', 'R x', 'ä x'],
          rows: rows.map((r) => [String(r.x), fixed(r.lx, 1), fixed(r.dx, 2), fm(r.Dx), fm(r.Nx), fm(r.Cx), fm(r.Mx), fm(r.Sx), fm(r.Rx), fixed(r.Nx / r.Dx, 4)]),
        };
        const out: Row[] = [
          ['Ages shown', `${rows[0].x}–${rows[rows.length - 1].x}`],
          ['Radix', `l${table.minAge} = 100,000`],
        ];
        return { rows: out, table: t };
      }),
    [f, table],
  );
  return (
    <>
      <Card>
        <TablePicker value={f.table} onChange={set('table')} />
        <FieldGrid>
          <Field label="Interest i %" value={f.i} onChangeText={set('i')} />
          <Field label="From age" value={f.from} onChangeText={set('from')} />
          <Field label="To age" value={f.to} onChangeText={set('to')} />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="life"
        tool="commutation"
        title={`Commutation columns · ${table.name} · ${f.i}%`}
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        table={res?.table}
        note="D = vˣ lₓ, N = Σ D, C = vˣ⁺¹ dₓ, M = Σ C, S = Σ N, R = Σ M. Then äₓ = Nₓ/Dₓ, Aₓ = Mₓ/Dₓ, ₙEₓ = Dₓ₊ₙ/Dₓ."
      />
    </>
  );
}
