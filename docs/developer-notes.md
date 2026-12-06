# MyTradez developer notes

MyTradez is a private trade journal for iOS and Android. Trades, setup tags, rules, the calendar, and closed-trade stats stay on the device. Settings can export a JSON backup or a trades CSV. Importing a backup replaces the journal on the device. Importing a `mytradez.trades.v1` file or a `mytradez.portable.v1` file adds those trades and leaves the rest of the journal in place. Export for AI shares a `mytradez.portable.v1` file of the trades, setup tags, and rules ([docs/bot-format.md](bot-format.md)). App lock is off until you turn it on. It uses the phone's Face ID, fingerprint, or device passcode. It does not tell you what to trade.

## Privacy

Trades stay in a SQLite database on the phone. The app has no account, no analytics, no ads, and no tracking SDK. It does not call a broker or a market-data service, and it does not send journal data over the network. Appearance and the app lock setting are stored in that same local database. On launch, expo-updates checks u.expo.dev for an app update. That check does not send journal data.

## Run it in Expo Go

Install [Expo Go](https://expo.dev/go) on your phone. This project uses Expo SDK 58, so Expo Go needs to support that SDK.

```bash
npm install
npx expo start
```

Scan the QR code with the iOS camera or the Android Expo Go app. Phone and computer need to be on the same network. The four tabs are Trades, Calendar, Stats, and Settings. Dark mode is the default. Settings can switch to light. Nothing is seeded: the journal starts empty.

The dev server also prints a web URL. That page is a client-only preview of the same UI. The journal itself is still the on-device database, including in that preview.

That preview stores the database with expo-sqlite in the browser's origin-private file system. The library's worker takes an exclusive sync access handle for every file in that directory. This app keeps one open connection for the page and reuses it if the module is evaluated again, and it closes that connection on `pagehide` so a reload can open a new one. A second tab still fails in `createSyncAccessHandle` while the first tab holds the handle. Close the other tab and try again.

The check before handing work on is:

```bash
npm run verify
```

That runs lint, typecheck, and tests. Origin does not execute `.github/workflows` on this repo, so that script is the gate. There is no EAS build in this milestone.

Bundle identifiers are placeholders: `com.example.mytradez` on both platforms. The URL scheme is `mytradez`.

## Layout

```text
app/                 Expo Router screens. Trades, trade detail, trade form, tags, and the other tabs.
src/calc/            Pure P&L and stats. No React, no Expo, no I/O.
src/db/              expo-sqlite migrations and the typed data-access functions.
src/trades/          Trade form validation and display formatting. No React.
src/theme/           Dark-default palette and the journal provider.
src/ui/              Shared screens, the trade form, and placeholders.
```

`src/db/index.ts` is the import surface for later work. Functions take the open `SQLiteDatabase` as their first argument. `openJournal()` opens `mytradez.db`, runs migrations, and reads the saved theme.

## Money and stats

Prices, fees, and P&L are integer cents. Quantity is stored as milli-units (`quantityMilli / 1000` is the share or contract count, so three decimal places). `toCalcInput()` does that conversion. Pass its result to `tradePnl`, `aggregateStats`, or `dailyPnl`. Gross P&L, entry notional, and stop risk are `price cents × quantity milli-units × multiplier`, divided by 1,000, with halves rounded away from zero. Do not multiply those factors in floating point.

Stock, crypto, and other trades must use multiplier 1. Option trades must use multiplier 100. The form sets that from the asset type, and the data layer rejects anything else. Timestamps are stored as ISO UTC. A close time before the open time is rejected. Entry from the form must be ISO with an offset or `Z`.

Closed trades are the ones with an exit price. Open trades are left out of win rate, expectancy, profit factor, drawdown, and the daily buckets.

- Win rate is wins divided by closed trades. A break-even trade is not a win and not a loss, and it stays in the denominator.
- Average loss is negative.
- Profit factor is gross wins divided by the absolute gross loss. It is `null` when nothing was lost, so an all-winner sample does not become infinity. It is `0` when there are losses and no wins.
- R is realized P&L divided by the absolute entry-to-stop distance, times quantity and multiplier. No stop, or a stop equal to entry, means `null`.
- Max drawdown is the largest peak-to-trough drop on the equity curve of closed trades, ordered by the caller-supplied `closedOn` day, then by input order. The curve starts at zero.
- Daily buckets group that same `closedOn` string. The calc module does not pick a timezone.
- Rule compliance is a split of trades the caller marks compliant or broken, with counts, total P&L, and the compliant rate. Leave trades with no checks out of the split. A trade is compliant only when every checked rule was followed.

## What M4 should know

Rules, the calendar, stats, backup, and the optional app lock are in the app.

Stats use `selectStatsTrades` and then `aggregateStats`. The equity line is `equityCurve`, the same closed-trade order as max drawdown, drawn with react-native-svg. Ranges are all, this month, the last 30 calendar days through today, and this year. The screen dates a close with `calendarDay` in the device timezone. A tag keeps trades that include that tag. Open trades stay out of the figures and are counted on their own. Average R is null when no closed trade in the view has a stop. Best and worst are the largest win and the largest loss; a sample with no win or no loss shows a dash there. Profit factor stays null when nothing was lost.

Schema version is 3. Version 3 adds `rules.position`. `rules.active = 0` is an archived rule. A missing `trade_rule_checks` row is unset; `followed = 1` is followed and `0` is broken. `reorderRules` rewrites positions for the ids it is given, active rules first when the screen moves one.

`complianceScore` and `classifyCompliance` in `src/calc/compliance.ts` are the rule math. The score is followed out of rated rules. Unset marks are not rated. A trade is `followed` only when every rated rule was followed, `broken` when any rated rule was broken, and `unrated` when nothing was rated. `ruleCompliance` still takes the caller's compliant flag for the later P&L split. Leave `unrated` trades out of that split.

`monthCalendar` in `src/calc/calendar.ts` builds the month. Pass closed trades through `toCalcInput` plus the trade id. The day is `calendarDay(closedAt, timeZone)` in the device timezone. Open trades are omitted. Weeks start on Sunday. A week total sums only the days inside the month, so the week totals add up to the month. Days outside the month are blank. Tone is `positive`, `negative`, `neutral` for a zero total, or `none`.

The web preview still holds one origin-private-file access handle per page. Do not add a second-tab retry. Selected-state announcements on the web controls are left for M5.
