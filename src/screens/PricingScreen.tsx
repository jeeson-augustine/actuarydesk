import { useMemo } from 'react';
import { useForm, useToolSwitch } from '../AppContext';
import { buhlmann, buhlmannStraub, limitedFluctuation, type LfBasis } from '../actuarial/credibility';
import { coverage, DIST_LABELS, DIST_PARAMS, fitAll, makeDist, varTvar, type DistName } from '../actuarial/distributions';
import { parseSeries } from '../actuarial/parse';
import { ruin, simulateAggregate, type Frequency } from '../actuarial/risk';
import { LineChart } from '../components/LineChart';
import { useTheme } from '../components/theme';
import { ToolResult } from '../components/ToolResult';
import { Card, ChipRow, DataArea, Field, FieldGrid, Muted, ToolTabs } from '../components/ui';
import { fixed, fmt, pct } from '../services/format';
import type { Row } from '../services/storage';
import { attempt, int, n, p, req, Screen } from './common';

type Tool = 'fit' | 'layer' | 'var' | 'agg' | 'ruin' | 'cred';

export default function PricingScreen() {
  const [tool, setTool] = useToolSwitch<Tool>('pricing', 'layer');
  return (
    <Screen title="Pricing & risk" subtitle="Loss distributions, layers, credibility, VaR, ruin">
      <ToolTabs
        tools={[
          { id: 'layer', label: 'Deductibles & limits' },
          { id: 'fit', label: 'Fit losses' },
          { id: 'cred', label: 'Credibility' },
          { id: 'var', label: 'VaR & TVaR' },
          { id: 'agg', label: 'Aggregate losses' },
          { id: 'ruin', label: 'Ruin' },
        ]}
        value={tool}
        onChange={setTool}
      />
      {tool === 'layer' && <Layer />}
      {tool === 'fit' && <Fit />}
      {tool === 'cred' && <Cred />}
      {tool === 'var' && <VarTool />}
      {tool === 'agg' && <Aggregate />}
      {tool === 'ruin' && <Ruin />}
    </Screen>
  );
}

const DISTS = Object.keys(DIST_LABELS) as DistName[];

function DistInputs({ f, set }: { f: Record<'dist' | 'p1' | 'p2', string>; set: (k: 'dist' | 'p1' | 'p2') => (v: string) => void }) {
  const names = DIST_PARAMS[f.dist as DistName] ?? DIST_PARAMS.lognormal;
  return (
    <>
      <Muted>Severity distribution</Muted>
      <ChipRow options={DISTS} value={f.dist as DistName} onChange={set('dist')} labels={DIST_LABELS} />
      <FieldGrid>
        <Field label={names[0]} value={f.p1} onChangeText={set('p1')} />
        {names[1] ? <Field label={names[1]} value={f.p2} onChangeText={set('p2')} /> : null}
      </FieldGrid>
    </>
  );
}

function distFrom(f: Record<'dist' | 'p1' | 'p2', string>) {
  const name = f.dist as DistName;
  const k = DIST_PARAMS[name].filter(Boolean).length;
  const params = [req(n(f.p1), DIST_PARAMS[name][0])];
  if (k > 1) params.push(req(n(f.p2), DIST_PARAMS[name][1] as string));
  return makeDist(name, params);
}

const LAYER_DEFAULTS = { dist: 'pareto', p1: '3', p2: '2000', ded: '500', lim: '10000', coins: '80', infl: '0', freq: '0.15', expense: '25', fixedExp: '15' };

function Layer() {
  const [f, set] = useForm('layer', LAYER_DEFAULTS);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const d = distFrom(f);
        const lim = f.lim.trim() ? req(n(f.lim), 'the limit') : Infinity;
        const r = coverage(d, { deductible: n(f.ded) || 0, limit: lim, coinsurance: f.coins.trim() ? req(p(f.coins), 'coinsurance') : 1, inflation: p(f.infl) || 0 });
        const freq = n(f.freq);
        const rows: Row[] = [
          ['Expected ground-up loss', fixed(r.groundUp, 2)],
          ['Expected payment per loss', fixed(r.perLoss, 2)],
          ['Expected payment per payment', fixed(r.perPayment, 2)],
          ['Probability of a payment', pct(r.probPayment, 3)],
          ['Loss elimination ratio (deductible)', pct(r.ler, 2)],
        ];
        if (freq > 0) {
          const pure = freq * r.perLoss;
          const ve = p(f.expense) || 0;
          const fe = n(f.fixedExp) || 0;
          rows.push(['Pure premium (frequency × per loss)', fixed(pure, 2)]);
          rows.push(['Gross premium (pure + fixed) ÷ (1 − variable)', fixed((pure + fe) / (1 - ve), 2)]);
        }
        return rows;
      }),
    [f],
  );
  return (
    <>
      <Card>
        <DistInputs f={f} set={set} />
        <FieldGrid>
          <Field label="Deductible d" value={f.ded} onChangeText={set('ded')} />
          <Field label="Max covered loss u (blank = none)" value={f.lim} onChangeText={set('lim')} placeholder="no limit" />
          <Field label="Coinsurance %" value={f.coins} onChangeText={set('coins')} />
          <Field label="Inflation %" value={f.infl} onChangeText={set('infl')} />
          <Field label="Claim frequency per exposure" value={f.freq} onChangeText={set('freq')} />
          <Field label="Variable expense + profit %" value={f.expense} onChangeText={set('expense')} />
          <Field label="Fixed expense per exposure" value={f.fixedExp} onChangeText={set('fixedExp')} />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="pricing"
        tool="layer"
        title={`${DIST_LABELS[f.dist as DistName]} layer ${f.ded} to ${f.lim || '∞'}`}
        inputs={f}
        rows={res}
        error={err}
        note="Loss Models conventions: payment = coinsurance × [(X∧u) − (X∧d)] on inflated losses; u is the maximum covered loss, so the policy limit is coinsurance × (u − d)."
      />
    </>
  );
}

const FIT_SAMPLE = '1200 350 4800 900 2600 15400 740 1900 3100 520 8800 1450 640 2300 33000 1100 410 5700 2900 980 1750 760 12600 3400 1300';

function Fit() {
  const [f, set] = useForm('fit', { data: FIT_SAMPLE, ded: '1000', lim: '' });
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const xs = parseSeries(f.data);
        const fits = fitAll(xs);
        const best = makeDist(fits[0].name, fits[0].params);
        const rows: Row[] = [['Losses', String(xs.length)], ['Sample mean', fixed(xs.reduce((s, x) => s + x, 0) / xs.length, 2)], ['Best by AIC', DIST_LABELS[fits[0].name]]];
        const ded = n(f.ded) || 0;
        const lim = f.lim.trim() ? n(f.lim) : Infinity;
        const table = {
          headers: ['Distribution', 'Parameters', 'Log-lik', 'AIC', 'KS', 'Layer cost'],
          rows: fits.map((r) => {
            const d = makeDist(r.name, r.params);
            let layer = '–';
            try {
              layer = fixed(coverage(d, { deductible: ded, limit: lim, coinsurance: 1, inflation: 0 }).perLoss, 2);
            } catch {
              layer = '–';
            }
            return [
              DIST_LABELS[r.name],
              r.params.map((v, k) => `${DIST_PARAMS[r.name][k]}=${fmt(v, 4)}`).join(' '),
              fixed(r.logLik, 2),
              fixed(r.aic, 2),
              fixed(r.ks, 4),
              layer,
            ];
          }),
        };
        const sorted = xs.slice().sort((a, b) => a - b);
        const emp = sorted.map((x, k) => ({ x, y: (k + 1) / sorted.length }));
        const top = sorted[sorted.length - 1];
        const fitted = Array.from({ length: 60 }, (_, k) => {
          const x = (top * (k + 1)) / 60;
          return { x, y: best.cdf(x) };
        });
        return { rows, table, emp, fitted, best: fits[0].name };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <DataArea label="Individual losses (any separators)" value={f.data} onChangeText={set('data')} rows={5} />
        <FieldGrid>
          <Field label="Price layer: deductible" value={f.ded} onChangeText={set('ded')} />
          <Field label="Max covered loss (blank = none)" value={f.lim} onChangeText={set('lim')} placeholder="no limit" />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="pricing"
        tool="fit"
        title="Loss distribution fit"
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        table={res?.table ? { ...res.table } : undefined}
        note="Maximum likelihood on complete, ground-up data, ranked by AIC (lower is better). Layer cost is the expected payment per loss for the deductible and limit under each fit."
      >
        {res && (
          <LineChart
            series={[
              { points: res.emp, label: 'Empirical CDF', color: c.series[0], dots: true },
              { points: res.fitted, label: `${DIST_LABELS[res.best]} fit`, color: c.series[1] },
            ]}
            zeroLine={false}
            xLabel="loss"
          />
        )}
      </ToolResult>
    </>
  );
}

const CRED_DEFAULTS = {
  mode: 'lf',
  P: '90',
  k: '5',
  basis: 'claims',
  cv: '2',
  claims: '400',
  freq: '0.05',
  obs: '520',
  prior: '450',
  n: '5',
  epv: '8000',
  vhm: '1200',
  mean: '520',
  mu: '450',
  data: '120, 130, 110, 140\n90, 85, 100, 95\n200, 180, 210, 170',
  expo: '',
};

function Cred() {
  const [f, set] = useForm('cred', CRED_DEFAULTS);
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        if (f.mode === 'lf') {
          const r = limitedFluctuation({
            p: req(p(f.P), 'P'),
            k: req(p(f.k), 'k'),
            basis: f.basis as LfBasis,
            cv: n(f.cv) || 0,
            observedClaims: req(n(f.claims), 'the observed claims'),
            frequency: n(f.freq),
            observed: n(f.obs) || 0,
            prior: n(f.prior) || 0,
          });
          return {
            rows: [
              ['z', fixed(r.z, 4)],
              ['n₀ = (z/k)²', fixed(r.n0, 2)],
              ['Full credibility (expected claims)', fixed(r.fullClaims, 1)],
              ['Full credibility (exposures)', Number.isFinite(r.fullExposures) ? fixed(r.fullExposures, 0) : '–'],
              ['Credibility Z = √(n / n_full)', fixed(r.Z, 4)],
              ['Credibility estimate', fixed(r.estimate, 2)],
            ] as Row[],
          };
        }
        if (f.mode === 'b') {
          const r = buhlmann(req(n(f.n), 'n'), req(n(f.epv), 'EPV'), req(n(f.vhm), 'VHM'), req(n(f.mean), 'the observed mean'), req(n(f.mu), 'the overall mean'));
          return {
            rows: [
              ['k = EPV / VHM', fixed(r.k, 4)],
              ['Z = n / (n + k)', fixed(r.Z, 4)],
              ['Credibility premium', fixed(r.estimate, 2)],
            ] as Row[],
          };
        }
        const parseM = (t: string) =>
          t
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => parseSeries(l));
        const values = parseM(f.data);
        const expo = f.expo.trim() ? parseM(f.expo) : undefined;
        const r = buhlmannStraub(values, expo);
        return {
          rows: [
            ['Overall mean', fixed(r.mean, 4)],
            ['EPV (within)', fixed(r.epv, 4)],
            ['VHM (between)', fixed(r.vhm, 4)],
            ['k', Number.isFinite(r.k) ? fixed(r.k, 4) : '∞ (no credibility)'],
          ] as Row[],
          table: {
            headers: ['Risk', 'Exposure', 'Mean', 'Z', 'Estimate'],
            rows: r.risks.map((x) => [x.label, fmt(x.exposure, 2), fixed(x.mean, 2), fixed(x.Z, 4), fixed(x.estimate, 2)]),
          },
        };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <ChipRow options={['lf', 'b', 'bs'] as const} value={f.mode as 'lf'} onChange={set('mode')} labels={{ lf: 'Limited fluctuation', b: 'Bühlmann', bs: 'Empirical Bühlmann–Straub' }} />
        {f.mode === 'lf' && (
          <>
            <ChipRow
              options={['claims', 'severity', 'aggregate'] as const}
              value={f.basis as 'claims'}
              onChange={set('basis')}
              labels={{ claims: 'Claim counts', severity: 'Severity', aggregate: 'Aggregate / pure premium' }}
            />
            <FieldGrid>
              <Field label="Probability P %" value={f.P} onChangeText={set('P')} />
              <Field label="Range k %" value={f.k} onChangeText={set('k')} />
              <Field label="Severity CV" value={f.cv} onChangeText={set('cv')} />
              <Field label="Observed claims n" value={f.claims} onChangeText={set('claims')} />
              <Field label="Frequency per exposure" value={f.freq} onChangeText={set('freq')} />
              <Field label="Observed value" value={f.obs} onChangeText={set('obs')} />
              <Field label="Prior / manual value" value={f.prior} onChangeText={set('prior')} />
            </FieldGrid>
          </>
        )}
        {f.mode === 'b' && (
          <FieldGrid>
            <Field label="Observations n" value={f.n} onChangeText={set('n')} />
            <Field label="EPV" value={f.epv} onChangeText={set('epv')} />
            <Field label="VHM" value={f.vhm} onChangeText={set('vhm')} />
            <Field label="Observed mean" value={f.mean} onChangeText={set('mean')} />
            <Field label="Overall mean μ" value={f.mu} onChangeText={set('mu')} />
          </FieldGrid>
        )}
        {f.mode === 'bs' && (
          <>
            <DataArea label="Losses (or loss ratios): one row per risk, one column per year" value={f.data} onChangeText={set('data')} rows={4} />
            <DataArea label="Exposures, same shape (blank = all 1)" value={f.expo} onChangeText={set('expo')} rows={3} />
          </>
        )}
      </Card>
      <ToolResult
        screen="pricing"
        tool="cred"
        title={f.mode === 'lf' ? 'Limited fluctuation credibility' : f.mode === 'b' ? 'Bühlmann credibility' : 'Empirical Bühlmann–Straub'}
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        table={res && 'table' in res ? res.table : undefined}
        note={f.mode === 'lf' ? 'Poisson claim counts. Standards: claims n₀; severity n₀·CV²; aggregate n₀(1 + CV²).' : f.mode === 'bs' ? 'Non-parametric estimators; when VHM ≤ 0 every Z is 0.' : undefined}
      />
    </>
  );
}

function VarTool() {
  const [f, set] = useForm('var', { dist: 'lognormal', p1: '9', p2: '1.5', levels: '90, 95, 99, 99.5' });
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const d = distFrom(f);
        const levels = parseSeries(f.levels).map((x) => (x > 1 ? x / 100 : x));
        const rows: Row[] = [
          ['Mean', fixed(d.mean, 2)],
          ['Standard deviation', fixed(Math.sqrt(d.variance), 2)],
        ];
        for (const l of levels) {
          const r = varTvar(d, l);
          rows.push([`VaR ${pct(l, 1)}`, fixed(r.var, 2)]);
          rows.push([`TVaR ${pct(l, 1)}`, fixed(r.tvar, 2)]);
        }
        return rows;
      }),
    [f],
  );
  return (
    <>
      <Card>
        <DistInputs f={f} set={set} />
        <DataArea label="Confidence levels %" value={f.levels} onChangeText={set('levels')} rows={1} />
      </Card>
      <ToolResult screen="pricing" tool="var" title={`VaR / TVaR · ${DIST_LABELS[f.dist as DistName]}`} inputs={f} rows={res} error={err} note="TVaR = VaR + E[(X − VaR)+] / (1 − p): the mean loss beyond VaR." />
    </>
  );
}

const AGG_DEFAULTS = { freqKind: 'poisson', lambda: '20', r: '4', beta: '5', dist: 'lognormal', p1: '8', p2: '1.2', ded: '', lim: '', sims: '20000', seed: '1', level: '99', threshold: '150000' };

function Aggregate() {
  const [f, set] = useForm('agg', AGG_DEFAULTS);
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const freq: Frequency = f.freqKind === 'poisson' ? { kind: 'poisson', lambda: req(n(f.lambda), 'λ') } : { kind: 'negbin', r: req(n(f.r), 'r'), beta: req(n(f.beta), 'β') };
        const r = simulateAggregate({
          freq,
          sev: distFrom(f),
          sims: int(f.sims, 'the number of simulations'),
          seed: int(f.seed, 'the seed'),
          level: req(p(f.level), 'the confidence level'),
          threshold: n(f.threshold) || 0,
          deductible: n(f.ded) || 0,
          limit: f.lim.trim() ? req(n(f.lim), 'the limit') : Infinity,
        });
        const rows: Row[] = [
          ['Mean aggregate loss (simulated)', fixed(r.mean, 0)],
          ['Standard deviation (simulated)', fixed(r.sd, 0)],
        ];
        if (Number.isFinite(r.exactMean)) {
          rows.push(['Mean (exact E[N]E[X])', fixed(r.exactMean, 0)]);
          rows.push(['Std dev (exact)', fixed(r.exactSd, 0)]);
        }
        rows.push([`VaR ${f.level}%`, fixed(r.var, 0)]);
        rows.push([`TVaR ${f.level}%`, fixed(r.tvar, 0)]);
        rows.push([`P(S > ${fmt(n(f.threshold) || 0)})`, pct(r.probExceed, 2)]);
        rows.push([`Stop-loss premium E[(S − ${fmt(n(f.threshold) || 0)})+]`, fixed(r.stopLoss, 0)]);
        return { rows, pts: r.percentiles.map((q) => ({ x: q.value, y: q.p })) };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <Muted>Claim count</Muted>
        <ChipRow options={['poisson', 'negbin'] as const} value={f.freqKind as 'poisson'} onChange={set('freqKind')} labels={{ poisson: 'Poisson', negbin: 'Negative binomial' }} />
        <FieldGrid>
          {f.freqKind === 'poisson' ? (
            <Field label="λ (mean claims)" value={f.lambda} onChangeText={set('lambda')} />
          ) : (
            <>
              <Field label="r" value={f.r} onChangeText={set('r')} />
              <Field label="β" value={f.beta} onChangeText={set('beta')} />
            </>
          )}
        </FieldGrid>
        <DistInputs f={f} set={set} />
        <FieldGrid>
          <Field label="Per-loss deductible" value={f.ded} onChangeText={set('ded')} placeholder="none" />
          <Field label="Per-loss max covered loss" value={f.lim} onChangeText={set('lim')} placeholder="none" />
          <Field label="Simulations" value={f.sims} onChangeText={set('sims')} />
          <Field label="Seed" value={f.seed} onChangeText={set('seed')} />
          <Field label="Confidence %" value={f.level} onChangeText={set('level')} />
          <Field label="Threshold / retention" value={f.threshold} onChangeText={set('threshold')} />
        </FieldGrid>
      </Card>
      <ToolResult
        screen="pricing"
        tool="agg"
        title="Aggregate loss simulation"
        inputs={f}
        rows={res?.rows ?? null}
        error={err}
        note="Collective risk model S = X₁ + … + X_N, simulated with a fixed seed so results repeat. Negative binomial uses mean rβ and variance rβ(1 + β)."
      >
        {res && <LineChart series={[{ points: res.pts, label: 'Distribution of S (CDF)', color: c.series[2] }]} zeroLine={false} xLabel="aggregate loss" />}
      </ToolResult>
    </>
  );
}

const RUIN_DEFAULTS = { dist: 'exponential', p1: '1000', p2: '1000', u: '5000', theta: '20', lambda: '100', horizon: '5', sims: '5000' };

function Ruin() {
  const [f, set] = useForm('ruin', RUIN_DEFAULTS);
  const c = useTheme();
  const [res, err] = useMemo(
    () =>
      attempt(() => {
        const sev = distFrom(f);
        const u = req(n(f.u), 'the initial surplus');
        const theta = req(p(f.theta), 'the loading θ');
        const lambda = req(n(f.lambda), 'λ');
        const horizon = n(f.horizon);
        const r = ruin({ u, theta, lambda, sev, horizon: horizon > 0 ? horizon : undefined, sims: int(f.sims || '5000', 'simulations'), seed: 1 });
        const rows: Row[] = [
          ['Premium rate c = (1+θ)λE[X]', fixed(r.premiumRate, 2)],
          ['Adjustment coefficient R', Number.isFinite(r.R) ? fmt(r.R, 8) : 'needs exponential or gamma claims'],
          ['Lundberg bound e^(−Ru)', Number.isFinite(r.lundberg) ? pct(r.lundberg, 4) : '–'],
        ];
        if (r.exact !== null) rows.push(['Exact ψ(u) (exponential claims)', pct(r.exact, 4)]);
        if (r.finite) rows.push([`Simulated ruin within ${fmt(r.finite.horizon)} years`, `${pct(r.finite.prob, 2)} (${r.finite.sims} paths)`]);
        const pts =
          Number.isFinite(r.R) && r.R > 0
            ? Array.from({ length: 41 }, (_, k) => {
                const uu = (k / 40) * Math.max(u * 2, 5 / r.R);
                return { x: uu, y: r.exact !== null ? Math.exp(-r.R * uu) / (1 + theta) : Math.exp(-r.R * uu) };
              })
            : null;
        return { rows, pts, exact: r.exact !== null };
      }),
    [f],
  );
  return (
    <>
      <Card>
        <DistInputs f={f} set={set} />
        <FieldGrid>
          <Field label="Initial surplus u" value={f.u} onChangeText={set('u')} />
          <Field label="Premium loading θ %" value={f.theta} onChangeText={set('theta')} />
          <Field label="Claims per year λ" value={f.lambda} onChangeText={set('lambda')} />
          <Field label="Finite horizon (years, 0 = skip)" value={f.horizon} onChangeText={set('horizon')} />
          <Field label="Simulation paths" value={f.sims} onChangeText={set('sims')} />
        </FieldGrid>
      </Card>
      <ToolResult screen="pricing" tool="ruin" title="Ruin probability (Cramér–Lundberg)" inputs={f} rows={res?.rows ?? null} error={err} note="Compound Poisson surplus process U(t) = u + ct − S(t). The finite-horizon figure is a Monte Carlo check of ruin at claim times.">
        {res?.pts && <LineChart series={[{ points: res.pts, label: res.exact ? 'ψ(u) vs surplus' : 'Lundberg bound vs surplus', color: c.series[4] }]} xLabel="initial surplus" />}
      </ToolResult>
    </>
  );
}
