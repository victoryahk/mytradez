<p align="center">
  <img src="assets/brand/icon.svg" alt="MyTradez logo: an M with an arrow, drawn inside an open book" width="140">
</p>

# MyTradez

A private trade journal for iOS and Android. It is built with React Native, Expo (SDK 58), and TypeScript.

You log a trade after you take it, check it against your own rules, and look back at how you are doing. Everything stays on your phone.

Austin built MyTradez with a team of AI agents. They wrote, reviewed, and tested the code. He set the scope and approved each step.

## Screenshots

These come from the Expo web build with made-up demo trades (tickers like DEMO and TEST).

| Trades | Rules checklist | Calendar | Stats |
| --- | --- | --- | --- |
| <img src="docs/screenshots/trades.png" width="200" alt="Trade list"> | <img src="docs/screenshots/trade-rules.png" width="200" alt="A trade with its rules checklist"> | <img src="docs/screenshots/calendar.png" width="200" alt="Month calendar with daily P&L"> | <img src="docs/screenshots/stats.png" width="200" alt="Closed-trade stats"> |

## Features

- Manual trade entry for stocks, options, crypto, and other assets. Open and closed trades, with fees, stop, target, notes, and an optional screenshot.
- Setup tags you define, with a color for each. A trade can have several.
- A rules checklist. Mark each of your rules followed, broken, or unset on every trade.
- A month calendar that colors each day by net P&L and totals each week.
- Stats on closed trades: net P&L, win rate, average win and loss, profit factor, expectancy, average R, max drawdown, and an equity curve. Filter by date range or tag.
- Export a JSON backup or a trades CSV. Import a backup or a trade file.
- Optional app lock with Face ID, fingerprint, or the device passcode.
- Dark mode by default, with a light mode.
- A black-and-white logo: an M with an arrow, inside an open book ([source SVG](assets/brand/icon.svg)).

## Privacy

Your journal is a SQLite database on the device. There is no account, no analytics, no ads, and no broker or market-data connection. The app does not send your trades over the network. See [docs/spec.md](docs/spec.md) for the full scope.

## Run it

You need Node.js 22 or newer and [Expo Go](https://expo.dev/go) on a phone that supports SDK 58.

```bash
npm ci
npx expo start
```

Scan the QR code with the phone camera (iOS) or Expo Go (Android). `npx expo start --web` runs a browser preview of the same UI.

Run the checks (lint, typecheck, and tests) with:

```bash
npm run verify
```

More notes for developers are in [docs/developer-notes.md](docs/developer-notes.md). The format for importing trades is in [docs/bot-format.md](docs/bot-format.md).

## Status

Preview build. The bundle identifiers are placeholders (`com.example.mytradez`). The app is not in the App Store or Google Play. It has been tested in Expo Go and on the web, but not yet on a physical phone.

## Demo data only, not advice

This repo holds demo data only. It has no real trades or accounts. MyTradez is a journal. It does not give trade advice, signals, or recommendations, and nothing in it is financial advice.

## License

MIT. See [LICENSE](LICENSE).
