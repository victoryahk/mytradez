# MyTradez (Trade Journal) — v1 Spec (draft, Nov 14 2026)

Owner: App Lead. App name: MyTradez. Repo: private Cursor-hosted (Origin). Platform: iOS + Android via React Native / Expo (managed workflow, TypeScript).
Goal: a fast, private, offline journal the user opens after a trade to log it, check it against personal rules, and review the results.

## Hard rules (non-negotiable)
- All data stays on the phone. No accounts, no cloud sync, no analytics/telemetry, no network calls for app data.
- No broker connections, no market data feeds, no trade advice, signals, or "suggested" trades anywhere in the UI or copy.
- No real trade data, secrets, or keys in the repo. Seed/demo data is clearly fake (tickers like DEMO, TEST).
- Free tooling only. Nothing paid, no store submission without the user's yes.

## v1 features
1. **Manual trade entry**
   - Fields: symbol, asset type (stock / option / crypto / other), direction (long/short), entry date-time, entry price, quantity, exit date-time, exit price (optional = open trade), fees, stop price (optional), target (optional), notes, optional screenshot (stored locally).
   - Option extras: underlying, strike, expiry, call/put, contracts (multiplier 100).
   - Computed: P&L ($), P&L (%), R-multiple when a stop is set, hold time.
   - Edit, duplicate, delete (with confirm). Open vs closed trades.
2. **Setup tags**
   - User-defined tags (e.g. "52-week-low bounce", "SPY open", "breakout"), color per tag, multi-select per trade. Add/rename/archive tags.
3. **Rules checklist**
   - User-defined rules list (e.g. "Risk ≤ cap", "Stop set before entry", "Fits a setup").
   - Per trade: check each rule followed / broken. Trade shows a compliance score.
   - Stats can filter by "all rules followed" vs "broke a rule".
4. **Calendar**
   - Month view, each day colored by net P&L (green/red/neutral) with daily total; tap a day to see its trades. Weekly totals row.
5. **Basic stats**
   - Date range filter (week / month / YTD / all / custom) and tag filter.
   - Net P&L, # trades, win rate, avg win, avg loss, profit factor, expectancy, avg R, largest win/loss, max drawdown (closed-trade equity curve), P&L by tag, rule-compliance rate and P&L when rules followed vs broken.
   - Simple equity curve chart.

## Also in v1
- Local backup: export all data to JSON/CSV via the share sheet; import from that JSON. (Still device-only; the user chooses where the file goes.)
- Optional app lock with Face ID / fingerprint (expo-local-authentication).
- Dark mode by default, light mode supported.

## Out of scope for v1
Broker/CSV broker imports, cloud sync, multi-device, market data, alerts, AI features, social/sharing, paid tiers.

## Technical
- Expo SDK (latest stable), TypeScript, Expo Router.
- Storage: expo-sqlite with a versioned migration layer. Money stored as integer cents / decimal-safe math.
- Pure, unit-tested calc module for P&L, R, stats (Jest). Calendar and stats read only from it.
- Lint + typecheck + tests in CI (GitHub Actions or equivalent, free tier).
- Builds: Expo Go / dev build for QA; EAS free tier only when we get to store builds, with the user's okay.

## Roadmap
- **M1 Foundation:** project scaffold, navigation, SQLite schema + migrations, calc module with tests, CI.
- **M2 Trades:** entry/edit/list/detail, options fields, tags.
- **M3 Rules + Calendar.**
- **M4 Stats + equity curve + export/import + app lock.**
- **M5 Polish + QA:** App QA pass, fixes, icons/splash, privacy text ("no data collected").
- **M6 Store prep:** listings, screenshots, privacy labels; submit only after the user says yes.

## Done = each milestone
PR reviewed by App Lead, CI green, App QA pass, then the user is told it's ready to try.
