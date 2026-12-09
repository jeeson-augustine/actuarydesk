import { useMemo } from 'react';
import { useForm, useToolSwitch } from '../AppContext';
import { parseSeries } from '../actuarial/parse';
import { bornhuetterFerguson, capeCod, chainLadder, mack, parseTriangle, TAYLOR_ASHE_INCREMENTAL, type FactorAverage } from '../actuarial/reserving';
import { ToolResult } from '../components/ToolResult';
import { Button, Card, ChipRow, DataArea, Field, FieldGrid, Muted, ToolTabs } from '../components/ui';
import { fixed, pct } from '../services/format';
import type { Row } from '../services/storage';
import { attempt, n, p, req, Screen } from './common';

type Tool = 'chainladder' | 'bf';

export default function ReservingScreen() {
  const [tool, setTool] = useToolSwitch<Tool>('reserving', 'chainladder');
  return (
    <Screen title="Claims reserving" subtitle="Chain ladder, Mack, Bornhuetter–Ferguson, Cape Cod">
      <ToolTabs
        tools={[
          { id: 'chainladder', label: 'Chain ladder & Mack' },
          { id: 'bf', label: 'BF & Cape Cod' },
        ]}
        value={tool}
        onChange={setTool}
      />
      {tool === 'chainladder' && <ChainLadderTool />}
      {tool === 'bf' && <BfTool />}
    </Screen>
  );
}

const SAMPLE_PREMIUM = '6000000, 6100000, 6200000, 6400000, 6600000, 6800000, 7000000, 7300000, 7600000, 7900000';

const m0 = (x: number) => fixed(x, 0);

function TriangleInput({ f, set }: { f: Record<'tri' | 'kind', string>; set: (k: 'tri' | 'kind') => (v: string) => void }) {
  return (
    <>
      <DataArea
        label="Triangle: one row per origin year (optional year label first)"
        value={f.tri}
        onChangeText={set('tri')}
        rows={8}
        placeholder={'2016, 357848, 1124788, …\n2017, 352118, 1236139, …'}
      />
      <ChipRow options={['incremental', 'cumulative'] as const} value={f.kind as 'incremental'} onChange={set('kind')} labels={{ incremental: 'Incremental', cumulative: 'Cumulative' }} />
      <Button
        small
        variant="secondary"
        title="Load Taylor–Ashe sample"
        onPress={() => {
          set('tri')(TAYLOR_ASHE_INCREMENTAL);
          set('kind')('incremental');
        }}
      />
    </>
  );
}

const CL_DEFAULTS = { tri: TAYLOR_ASHE_INCREMENTAL, kind: 'incremental', tail: '1', avg: 'volume' };

function ChainLadderTool() {
  const [f, set] = useForm('chainladder', CL_DEFAULTS);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const { origins, cumulative } = parseTriangle(f.tri, f.kind === 'incremental');
        const tail = req(n(f.tail), 'the tail factor');
        const avg = f.avg as FactorAverage;
        const cl = chainLadder(cumulative, tail, avg);
        let mk: ReturnType<typeof mack> | null = null;
        let mackNote = '';
        if (tail === 1 && avg === 'volume') {
          try {
            mk = mack(cumulative);
          } catch (e) {
            mackNote = e instanceof Error ? e.message : String(e);
          }
        } else mackNote = 'Mack standard errors need volume-weighted factors and no tail.';
        const rows: Row[] = [
          ['Total paid / reported to date', m0(cl.totalLatest)],
          ['Total ultimate', m0(cl.totalUltimate)],
          ['Total reserve (IBNR)', m0(cl.totalReserve)],
        ];
        if (mk) {
          rows.push(['Mack standard error (total)', m0(mk.totalSe)]);
          rows.push(['Coefficient of variation', pct(mk.totalSe / mk.totalReserve, 2)]);
          // Lognormal 75th and 95th percentiles of the total reserve, as is common practice.
          const s2 = Math.log(1 + (mk.totalSe / mk.totalReserve) ** 2);
          const mu = Math.log(mk.totalReserve) - s2 / 2;
          rows.push(['Reserve 75th pct (lognormal)', m0(Math.exp(mu + 0.6744898 * Math.sqrt(s2)))]);
          rows.push(['Reserve 95th pct (lognormal)', m0(Math.exp(mu + 1.6448536 * Math.sqrt(s2)))]);
        }
        rows.push(['Age-to-age factors', cl.factors.map((x) => fixed(x, 4)).join(' · ')]);
        const headers = ['Origin', 'Latest', 'CDF', '% dev', 'Ultimate', 'Reserve', ...(mk ? ['Mack SE', 'CV'] : [])];
        const trows = origins.map((o, i) => [
          o,
          m0(cl.latest[i]),
          fixed(cl.originCdf[i], 4),
          pct(cl.percentReported[i], 1),
          m0(cl.ultimate[i]),
          m0(cl.reserve[i]),
          ...(mk ? [m0(mk.se[i]), Number.isFinite(mk.cv[i]) ? pct(mk.cv[i], 1) : '–'] : []),
        ]);
        trows.push(['Total', m0(cl.totalLatest), '', '', m0(cl.totalUltimate), m0(cl.totalReserve), ...(mk ? [m0(mk.totalSe), pct(mk.totalSe / mk.totalReserve, 1)] : [])]);
        return { rows, table: { headers, rows: trows }, mackNote };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <TriangleInput f={f} set={set} />
        <FieldGrid>
          <Field label="Tail factor" value={f.tail} onChangeText={set('tail')} />
        </FieldGrid>
        <Muted>Factor average</Muted>
        <ChipRow options={['volume', 'simple'] as const} value={f.avg as FactorAverage} onChange={set('avg')} labels={{ volume: 'Volume-weighted', simple: 'Simple average' }} />
      </Card>
      <ToolResult
        screen="reserving"
        tool="chainladder"
        title="Chain-ladder reserve"
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        table={res?.table}
        note={`Reserve = ultimate − latest diagonal (IBNR including IBNER on reported data; total unpaid on paid data). Mack (1993) standard errors with his extrapolation for the last σ². ${res?.mackNote ?? ''}`}
      />
    </>
  );
}

const BF_DEFAULTS = { tri: TAYLOR_ASHE_INCREMENTAL, kind: 'incremental', tail: '1', premium: SAMPLE_PREMIUM, elr: '70', method: 'bf' };

function BfTool() {
  const [f, set] = useForm('bf', BF_DEFAULTS);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const { origins, cumulative } = parseTriangle(f.tri, f.kind === 'incremental');
        const prem = parseSeries(f.premium);
        const tail = req(n(f.tail), 'the tail factor');
        const r = f.method === 'cc' ? capeCod(cumulative, prem, tail) : bornhuetterFerguson(cumulative, prem, req(p(f.elr), 'the expected loss ratio'), tail);
        const cl = chainLadder(cumulative, tail);
        const rows: Row[] = [];
        if (r.capeCodElr !== undefined) rows.push(['Cape Cod ELR', pct(r.capeCodElr, 2)]);
        rows.push(['Total ultimate', m0(r.totalUltimate)]);
        rows.push([`Total reserve (${r.method})`, m0(r.totalReserve)]);
        rows.push(['Chain-ladder reserve (for comparison)', m0(cl.totalReserve)]);
        const trows = origins.map((o, i) => [o, m0(prem[i]), pct(r.elr[i], 1), m0(r.latest[i]), pct(r.percentReported[i], 1), m0(r.ultimate[i]), m0(r.reserve[i]), m0(cl.reserve[i])]);
        trows.push(['Total', m0(prem.reduce((a, b) => a + b, 0)), '', m0(cl.totalLatest), '', m0(r.totalUltimate), m0(r.totalReserve), m0(cl.totalReserve)]);
        return { rows, table: { headers: ['Origin', 'Premium', 'ELR', 'Latest', '% dev', 'Ultimate', 'Reserve', 'CL reserve'], rows: trows } };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <TriangleInput f={f} set={set} />
        <DataArea label="Earned premium per origin (same order)" value={f.premium} onChangeText={set('premium')} rows={2} />
        <ChipRow options={['bf', 'cc'] as const} value={f.method as 'bf'} onChange={set('method')} labels={{ bf: 'Bornhuetter–Ferguson', cc: 'Cape Cod' }} />
        <FieldGrid>
          {f.method === 'bf' && <Field label="Expected loss ratio %" value={f.elr} onChangeText={set('elr')} />}
          <Field label="Tail factor" value={f.tail} onChangeText={set('tail')} />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="reserving"
        tool="bf"
        title={f.method === 'cc' ? 'Cape Cod reserve' : `Bornhuetter–Ferguson reserve (ELR ${f.elr}%)`}
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        table={res?.table}
        note="BF: reserve = premium × ELR × (1 − 1/CDF), with the chain-ladder development pattern. Cape Cod estimates one ELR from the data: Σ latest ÷ Σ (premium × % developed). The sample premiums are illustrative."
      />
    </>
  );
}
