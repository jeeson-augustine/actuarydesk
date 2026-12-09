# ActuaryDesk

**A pocket actuarial toolkit for iPhone, iPad and Android.** Life contingencies, interest theory,
claims reserving, loss pricing, credibility, risk and pensions: the calculations a life, P&C or
pensions actuary reaches for every day, plus exam-style worked examples. Works fully offline,
needs no account, no data subscription and no API key.

Created by **Jeeson Augustine**, co-authored with **Claude** (Anthropic).

## Features

### 1. Life contingencies (ℓ tab)
- **Survival**: ₜpₓ, ₜqₓ, deferred ₜ|ᵤqₓ, lₓ, curtate and complete life expectancy (whole or
  temporary), fractional ages by UDD or constant force, and a survival curve.
- **Insurance & annuity**: whole life, term, endowment and pure endowment; annual, m-thly (UDD)
  or continuous; annuity-due and annuity-immediate; net premium per unit.
- **Premium & reserve**: equivalence-principle level premiums (limited premium term optional),
  prospective net premium reserves for every policy year, with a chart and a full schedule.
- **Joint life**: joint-life and last-survivor annuities and insurances, reversionary annuity,
  expected first and second death, with a different table for each life.
- **Commutation**: D, N, C, M, S, R columns and äₓ for any age range.

### 2. Interest theory (% tab)
- **Rate converter**: i, i⁽ᵐ⁾, d, d⁽ᵐ⁾ and δ, each to all the others.
- **Annuities certain**: aₙ, äₙ, sₙ, s̈ₙ, āₙ, (Ia)ₙ, (Da)ₙ, perpetuity.
- **TVM solver**: N, I/Y, PV, PMT, FV with BGN/END, in the BA II Plus sign convention.
- **Amortization**: level-payment schedule with interest/principal split and balance chart.
- **Yield & duration**: NPV, IRR, Macaulay and modified duration, convexity.
- **Immunization**: Redington check of asset vs liability cash flows, surplus under rate shifts.

### 3. Claims reserving (▦ tab)
- Paste a triangle (incremental or cumulative, with or without year labels) or load the
  Taylor–Ashe sample.
- **Chain ladder** (volume-weighted or simple factors, tail factor), CDFs, % developed, ultimates
  and IBNR by origin.
- **Mack (1993) standard errors** by origin and in total, CVs, and lognormal 75th/95th percentiles.
- **Bornhuetter–Ferguson** with an expected loss ratio, and **Cape Cod** with the ELR estimated
  from the data, side by side with chain ladder.

### 4. Pricing & risk (λ tab)
- **Deductibles & limits**: expected payment per loss and per payment, probability of payment,
  loss elimination ratio, with coinsurance and inflation; pure and gross premium with expenses.
- **Fit losses**: maximum-likelihood fits of exponential, lognormal, Pareto, gamma and Weibull,
  ranked by AIC with log-likelihood and KS statistic, the layer cost under each fit, and an
  empirical vs fitted CDF chart.
- **Credibility**: limited fluctuation (claims, severity, aggregate), Bühlmann, and empirical
  Bühlmann–Straub from a risks × years grid with optional exposures.
- **VaR & TVaR** for any of the five distributions at several levels.
- **Aggregate losses**: Monte Carlo collective risk model (Poisson or negative binomial counts),
  per-loss deductible and limit, VaR, TVaR, exceedance probability and stop-loss premium, with
  exact compound moments for comparison. Seeded, so results repeat.
- **Ruin**: Cramér–Lundberg adjustment coefficient, Lundberg bound, exact ruin probability for
  exponential claims, and simulated finite-horizon ruin.

### 5. Pensions (℘ tab)
- **Benefit obligations** for a final-salary member: accrued and projected benefits, ABO, PBO,
  normal cost (projected and traditional unit credit), PV of future benefits; monthly or yearly
  pension, salary growth and COLA.
- **Lump sum vs annuity**: value of a life (or certain-and-life) pension, break-even interest
  rate, payback years and a value-vs-rate chart.

### 6. Desk (☰ tab)
- **Saved**: every saved calculation, tap to reopen with the same inputs; export all as CSV or PDF.
- **Exam prep**: 14 original worked examples in the style of the SOA/CAS/IFoA exams (life
  contingencies, interest, reserving, pricing, credibility, ruin, pensions). Reveal the steps,
  then open the calculator with the inputs filled in.
- **Formulas**: a formula reference that opens full screen.
- **Life tables**: see every table and its source; import your own from CSV (age with qₓ or lₓ)
  or build one from Makeham's or Gompertz's law.
- **Settings**: dark, light or match-phone theme; **app lock** with Face ID / Touch ID /
  fingerprint / device passcode.

Every result can be **saved, copied, or exported as CSV or PDF** (schedules and triangles included).

## Life tables and their sources

| Table | Source | Licence |
|---|---|---|
| Standard Ultimate Life Table (SULT) | Society of Actuaries. Defined by Makeham's law μₓ = 0.00022 + 2.7×10⁻⁶ · 1.124ˣ from age 20; the app generates it from that formula. | Formula, no copied data |
| US SSA 2022 male / female | US Social Security Administration, Office of the Chief Actuary, [Period Life Table 2022 (2025 Trustees Report)](https://www.ssa.gov/oact/STATS/table4c6_2022_TR2025.html) | US government work, public domain |
| Your own | CSV import or Makeham/Gompertz parameters | Yours |

The bundled SSA data is checked in the tests against the published lₓ and life expectancies.

## Accuracy

The maths lives in `src/actuarial/` as plain TypeScript with no UI code and is unit-tested
against published reference values (`npm test`):

| Area | Checked against |
|---|---|
| SULT lₓ, äₓ, Aₓ at 5% | SOA SULT tables (ä₄₅ = 17.8162, A₄₅ = 0.15161, ä₆₅ = 13.5498, A₆₅ = 0.35477, l₆₅ = 94,579.7) |
| SSA 2022 table | Published l₃₀, l₆₅ and e̊₀, e̊₆₅, e̊₈₅ for both sexes |
| De Moivre, constant force | Closed forms (e̊₄₀ = 30 at ω = 100; Aₓ = qv/(1 − pv)) |
| m-thly, reserves, joint lives, commutation | UDD α(m)/β(m), A = 1 − dä, ₜV = 1 − äₓ₊ₜ/äₓ, äₓ̄ᵧ̄ = äₓ + äᵧ − äₓᵧ, äₓ = Nₓ/Dₓ |
| Interest | Standard annuity tables (a₁₀ at 5% = 7.721735), 30-year mortgage (1,199.10), par-bond duration = äₙ |
| Chain ladder and Mack | Taylor–Ashe triangle in Mack (1993): reserve 18,680,856, total SE 2,447,095 and every origin's SE |
| BF and Cape Cod | Hand-worked triangle |
| Loss distributions | Loss Models closed forms (Pareto LEV, VaR, TVaR), LEV = ∫S(x)dx for gamma, Weibull, lognormal, MLE score equations |
| Credibility | n₀ = 1,082.2 at P = 90%, k = 5%; Bühlmann–Straub estimators by hand |
| Ruin and aggregate | ψ(u) for exponential claims; compound Poisson / negative binomial moments |
| Exam examples | Every worked answer is recomputed by the engine |

Results are model outputs for information and study; they are not actuarial advice or a signed
actuarial opinion.

## Run it

```bash
npm install
npx expo start          # scan the QR code with Expo Go on your phone
npm test                # unit tests and app smoke tests
npm run typecheck
npm run lint
```

Expo Go is enough for everything except checking the app lock on a real build; for that, make a
development build with `npx eas-cli@latest build --profile development`.

Stack: Expo SDK 58, React Native 0.88, TypeScript, `react-native-svg` for charts, AsyncStorage for
saved items and imported tables. Navigation is a simple in-app tab bar, the same pattern as
QuantDesk. App ID `ch.jeesonaugustine.actuarydesk`.

## Store release

See [docs/STORE_SUBMISSION.md](docs/STORE_SUBMISSION.md) for the steps that need your own Apple and
Google accounts, and [docs/PRIVACY.md](docs/PRIVACY.md) for the privacy policy.

## Credits

Author: Jeeson Augustine · Co-author: Claude (Anthropic)
