# Publishing ActuaryDesk to the App Store and Google Play

Everything in code is ready. What is left needs **your** developer accounts, payments and identity,
so only you can do it. If you already set these up for QuantDesk or your other apps, reuse them
and skip section 1.

## 1. Accounts you need (you)

| Account | Cost | Notes |
|---|---|---|
| [Apple Developer Program](https://developer.apple.com/programs/enroll/) | USD 99 / year | Enrol with your Apple ID (two-factor on). Approval takes 1–2 days. |
| [Google Play Console](https://play.google.com/console/signup) | USD 25 once | Personal accounts need ID verification. **New personal accounts must run a closed test with at least 12 testers for 14 days** before production. |
| [Expo / EAS](https://expo.dev/signup) | Free tier is enough | Builds and signs in the cloud, so you need no Mac for iOS. |

No API key or server is needed.

## 2. Before the first build

1. **Name.** Search both stores for "ActuaryDesk". If it is taken, use a longer store name such as
   **"ActuaryDesk: Actuarial Toolkit"**; the home-screen name can stay "ActuaryDesk".
2. **Icon.** `assets/icon.png` is a simple generated icon (a survival curve with ä). Replace it with
   designed artwork if you like (1024×1024, no transparency for iOS).
3. **Privacy policy URL.** Publish `docs/PRIVACY.md` (GitHub Pages, or make the repo public and
   link the file) and keep the URL.
4. **Try it on a phone** with Expo Go (`npx expo start`), including iPad if you have one.

## 3. Build

```bash
npm install
npx eas-cli@latest login
npx eas-cli@latest init                        # links the project to your Expo account
npx eas-cli@latest build --platform all --profile production
```

Let EAS create and manage the iOS certificates and Android upload key (answer **yes**).

## 4. Google Play

1. Play Console › *Create app* › name, default language, *App*, *Free*.
2. *App content*: privacy policy URL, **no ads**, content rating questionnaire, target audience 18+.
   **Data safety**: *No data collected, no data shared*.
   **Financial features declaration**: choose *none of these* (it is a calculator; it does not
   sell insurance, lend or hold money).
3. Upload the `.aab` (`npx eas-cli@latest submit --platform android`, needs a Google service
   account key, see [Expo docs](https://docs.expo.dev/submit/android/)), or upload it by hand.
4. **Closed test**: add 12+ testers' emails, keep it running 14 days, then apply for production.
5. Store listing: descriptions (below), 2+ phone screenshots and 7" / 10" tablet screenshots,
   512×512 icon, 1024×500 feature graphic. Category: *Finance*.

## 5. Apple App Store

1. [App Store Connect](https://appstoreconnect.apple.com/) › *Apps* › *+* › bundle ID
   `ch.jeesonaugustine.actuarydesk`, SKU `actuarydesk`.
2. `npx eas-cli@latest submit --platform ios` uploads the build to TestFlight.
3. Fill in: privacy policy URL, **App Privacy: Data Not Collected**, age rating 4+, category *Finance*, screenshots for 6.9" and 6.5" iPhones and
   13" iPad (`supportsTablet` is on).
4. Review notes: *"ActuaryDesk is an offline calculator for actuaries and actuarial students: life
   tables, insurance and annuity values, interest theory, claims reserving, loss pricing and pension
   valuation. No account, no network access, no data collection. It does not sell insurance."*
5. Submit for review.

## Store text (draft)

**Subtitle / short description:** Life, reserving, pricing and pension maths. Offline.

**Full description:**
> ActuaryDesk is the actuarial toolkit for your pocket: the calculations life, P&C and pensions
> actuaries reach for every day, and a study companion for the exams. Fully offline.
>
> • Life contingencies: survival probabilities, life expectancy, whole life, term and endowment
>   insurance, annuities (annual, monthly, continuous), net premiums and reserves, joint and
>   last-survivor lives, commutation columns
> • Life tables: SOA Standard Ultimate Life Table, US Social Security 2022 tables, or import your own
> • Interest theory: rate conversions, annuities certain, a TVM solver, amortization schedules,
>   IRR, duration, convexity and Redington immunization
> • Reserving: chain ladder with Mack standard errors, Bornhuetter–Ferguson and Cape Cod
> • Pricing: deductibles, limits, coinsurance and inflation on five loss distributions, maximum
>   likelihood fitting, credibility (classical, Bühlmann, Bühlmann–Straub)
> • Risk: VaR and TVaR, aggregate loss simulation, ruin probabilities
> • Pensions: ABO, PBO and normal cost; lump sum vs annuity
> • Exam prep: worked examples that open the right calculator
> • Save calculations, export to CSV or PDF, dark theme, Face ID lock
>
> No account, no ads, no tracking. Your numbers never leave your phone.
>
> Created by Jeeson Augustine, co-authored with Claude (Anthropic).
