# Bot trade file (`mytradez.trades.v1`)

This is the file a bot writes when it wants to hand trades to MyTradez. The person imports it on the phone. MyTradez has no account, no server, and no network call for this file. The file stays wherever that person puts it.

The file is a trade list in plain units. It is not the full journal backup. Importing it adds trades. It does not replace the journal, and it does not change rules, tags that already exist, appearance, or the app lock setting.

A full backup is a different file. It has `schemaVersion: 1`, stores money as integer cents, and **Import backup** replaces the journal. This file has `schema: "mytradez.trades.v1"`, stores dollars and share quantities, and **Import trades** appends.

MyTradez does not add advice or signals to the file. Write only the trades you were given.

## File

```json
{
  "schema": "mytradez.trades.v1",
  "trades": []
}
```

`trades` is an array. One trade is an array of one object. Extra fields on the file or on a trade are ignored.

## Trade

| Field | Required | What to write |
| --- | --- | --- |
| `id` | No | Your stable id, 1 to 80 characters, no space at either end. The same id is the same trade. |
| `ticker` | Yes | Same rules as the trade form: 1 to 10 letters, numbers, dots, dashes, or slashes. `demo` is stored as `DEMO`. |
| `side` | Yes | `long` or `short`. |
| `qty` | Yes | Shares, greater than zero, at most 3 decimal places. |
| `entryPrice` | Yes | Dollars, at most 2 decimal places (whole cents). `10.5` is $10.50. |
| `entryDate` | Yes | `YYYY-MM-DD`, or a timestamp with seconds and a timezone. |
| `exitPrice` | No | Dollars, same cent rule. Omit it to leave the trade open. |
| `exitDate` | No | Same date rule as `entryDate`. Omit it to close at the entry time. An exit date without an exit price is rejected. |
| `tags` | No | Array of tag names, 1 to 40 characters each. A name that already exists is reused, including an archived tag, which stays archived. A new name is created. |
| `notes` | No | Text, 8000 characters or fewer. |

Prices and quantities may be JSON numbers or numeric strings. `10`, `10.50`, and `"10.50"` are the same price. A third decimal on a price is rejected. These trades are stored as stocks: multiplier 1, no fees, no stop, no target, no option fields, and no screenshot. Those details belong in the full backup.

A date with no time is noon on that calendar day in the phone's timezone, so the calendar day matches the date you wrote. A timestamp must look like `2026-06-04T15:30:00Z` or `2026-06-04T08:30:00-07:00`.

## Example

```json
{
  "schema": "mytradez.trades.v1",
  "trades": [
    {
      "id": "example-demo-long",
      "ticker": "DEMO",
      "side": "long",
      "qty": 10,
      "entryPrice": 25.5,
      "entryDate": "2026-06-01",
      "exitPrice": 26.25,
      "exitDate": "2026-06-03",
      "tags": ["Sample setup"],
      "notes": "Fake example. Not a real trade."
    },
    {
      "ticker": "TEST",
      "side": "short",
      "qty": 2.5,
      "entryPrice": 100,
      "entryDate": "2026-06-04T15:30:00Z",
      "tags": ["Sample setup", "sample setup"],
      "notes": "Open example. No exit yet."
    }
  ]
}
```

The first trade uses an id you chose. The second omits `id`. MyTradez then derives an id from the ticker, side, quantity, prices, dates, notes, and tags. Writing the same trade again produces the same id. Changing a field produces a new id. Letter case on the ticker and the order of the tags do not. If you set `id`, that string is the identity even when the other fields change.

## Import

In Settings, **Import trades** reads a `mytradez.trades.v1` file or a `mytradez.portable.v1` file and shows a count before it writes anything. A portable file contributes its `trades` array. The header, the rules, and the tag list are ignored. Tag names on a trade are still applied. The checks below are the same for both files.

- The count is how many trades will be added.
- A row whose id is already in the file or already in the journal is skipped.
- A row that fails validation is not added. The screen names the row and the reason. The other rows still import.
- Nothing is written until the person confirms. Cancel leaves the journal as it was.
- Confirm appends the trades and creates any missing tags. Existing trades, rules, and settings stay.

**Import backup** is unchanged. It only accepts the full backup, and it replaces the journal after a separate confirmation.

## Open a new trade from a link

The app registers the `mytradez` URL scheme. This link opens the new-trade screen and fills the fields it can:

```text
mytradez://trade/new?ticker=DEMO&side=long&qty=10&entry=25.50&date=2026-06-01&exit=26.25&tags=Sample%20setup
```

| Param | What it fills |
| --- | --- |
| `ticker` | Ticker, with the same rules as the form. |
| `side` | `long` or `short`. |
| `qty` | Quantity, at most 3 decimal places. |
| `entry` | Entry price in dollars, at most 2 decimal places. |
| `date` | Entry date, same as `entryDate` in the trade file. |
| `exit` | Exit price in dollars. There is no exit-date param. Saving then closes the trade at the entry time, the same as typing an exit price and leaving the exit time empty. |
| `tags` | Comma-separated tag names, or repeated `tags` params. A name that is not already in the journal is left out. The link does not create a tag. |

The link does not save. The person reviews the form and taps **Save trade**. A param that fails those checks is dropped and the other params stay. A dropped field keeps the value the new-trade screen already shows.

## Portable journal (`mytradez.portable.v1`)

Settings → **Export for AI** shares one text file, `mytradez.portable.v1.txt`. A short header says what the file is. A blank line follows, then one JSON object:

```json
{
  "schema": "mytradez.portable.v1",
  "trades": [
    {
      "id": "example-portable-1",
      "ticker": "DEMO",
      "side": "long",
      "qty": 10,
      "entryPrice": 25.5,
      "entryDate": "2026-06-01T16:00:00.000Z",
      "exitPrice": 26.25,
      "exitDate": "2026-06-03T16:00:00.000Z",
      "tags": ["Sample setup"],
      "notes": "Fake example. Not a real trade."
    }
  ],
  "tags": [
    { "name": "Sample setup", "color": "#6B8F71", "archived": false }
  ],
  "rules": [
    { "name": "Stop set before entry", "description": "", "active": true }
  ]
}
```

`trades` uses the trade-list fields above, and each `id` is that trade's id in the journal. Trades are in the same order as the journal list, newest first. **Import trades** reads this file: it takes the `trades` array and skips the header, the rules, and the tag list. An id already in the journal is skipped, so importing the same file again does not add a second copy. Tag names on a trade are created or reused. Rules in the file are not added. `tags` in the file are the setup tags. `rules` are the checklist in checklist order. `active: false` is an archived rule.

The file does not include the app lock setting, appearance, screenshots, fees, stops, targets, or option fields. The full backup is the file that has the rest of the journal, still without the app lock setting and without screenshot files. The header and the JSON are only the person's own trades, tags, and rules.
