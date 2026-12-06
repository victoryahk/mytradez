import type { Migration } from './plan';

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE trades (
        id TEXT PRIMARY KEY NOT NULL,
        symbol TEXT NOT NULL,
        side TEXT NOT NULL CHECK (side IN ('long', 'short')),
        instrument TEXT NOT NULL CHECK (instrument IN ('stock', 'option')),
        status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
        quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
        multiplier INTEGER NOT NULL CHECK (multiplier > 0),
        entry_price_cents INTEGER NOT NULL CHECK (entry_price_cents >= 0),
        exit_price_cents INTEGER CHECK (exit_price_cents IS NULL OR exit_price_cents >= 0),
        stop_price_cents INTEGER CHECK (stop_price_cents IS NULL OR stop_price_cents >= 0),
        fees_cents INTEGER NOT NULL DEFAULT 0 CHECK (fees_cents >= 0),
        opened_at TEXT NOT NULL,
        closed_at TEXT,
        notes TEXT NOT NULL DEFAULT '',
        option_type TEXT CHECK (option_type IS NULL OR option_type IN ('call', 'put')),
        strike_cents INTEGER CHECK (strike_cents IS NULL OR strike_cents >= 0),
        expiration TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (
          (status = 'open' AND exit_price_cents IS NULL AND closed_at IS NULL)
          OR (status = 'closed' AND exit_price_cents IS NOT NULL AND closed_at IS NOT NULL)
        ),
        CHECK (
          (instrument = 'stock' AND option_type IS NULL AND strike_cents IS NULL AND expiration IS NULL)
          OR (instrument = 'option' AND option_type IS NOT NULL AND strike_cents IS NOT NULL AND expiration IS NOT NULL)
        )
      )`,
      `CREATE TABLE tags (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE trade_tags (
        trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY (trade_id, tag_id)
      )`,
      `CREATE TABLE rules (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE trade_rule_checks (
        trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        rule_id TEXT NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
        followed INTEGER NOT NULL CHECK (followed IN (0, 1)),
        PRIMARY KEY (trade_id, rule_id)
      )`,
      `CREATE TABLE preferences (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      )`,
      'CREATE INDEX idx_trades_opened_at ON trades(opened_at)',
      'CREATE INDEX idx_trades_closed_at ON trades(closed_at)',
      'CREATE INDEX idx_trade_tags_tag ON trade_tags(tag_id)',
      'CREATE INDEX idx_trade_rule_checks_rule ON trade_rule_checks(rule_id)',
    ],
  },
  {
    version: 2,
    foreignKeys: 'off',
    statements: [
      `CREATE TABLE trades_new (
        id TEXT PRIMARY KEY NOT NULL,
        symbol TEXT NOT NULL,
        side TEXT NOT NULL CHECK (side IN ('long', 'short')),
        instrument TEXT NOT NULL CHECK (instrument IN ('stock', 'option', 'crypto', 'other')),
        status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
        quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
        multiplier INTEGER NOT NULL CHECK (multiplier > 0),
        entry_price_cents INTEGER NOT NULL CHECK (entry_price_cents >= 0),
        exit_price_cents INTEGER CHECK (exit_price_cents IS NULL OR exit_price_cents >= 0),
        stop_price_cents INTEGER CHECK (stop_price_cents IS NULL OR stop_price_cents >= 0),
        target_price_cents INTEGER CHECK (target_price_cents IS NULL OR target_price_cents >= 0),
        fees_cents INTEGER NOT NULL DEFAULT 0 CHECK (fees_cents >= 0),
        opened_at TEXT NOT NULL,
        closed_at TEXT,
        notes TEXT NOT NULL DEFAULT '',
        screenshot_path TEXT,
        underlying TEXT,
        option_type TEXT CHECK (option_type IS NULL OR option_type IN ('call', 'put')),
        strike_cents INTEGER CHECK (strike_cents IS NULL OR strike_cents >= 0),
        expiration TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (
          (status = 'open' AND exit_price_cents IS NULL AND closed_at IS NULL)
          OR (status = 'closed' AND exit_price_cents IS NOT NULL AND closed_at IS NOT NULL)
        ),
        CHECK (
          (
            instrument IN ('stock', 'crypto', 'other')
            AND option_type IS NULL
            AND strike_cents IS NULL
            AND expiration IS NULL
            AND underlying IS NULL
          )
          OR (
            instrument = 'option'
            AND option_type IS NOT NULL
            AND strike_cents IS NOT NULL
            AND expiration IS NOT NULL
            AND (underlying IS NULL OR length(trim(underlying)) > 0)
          )
        ),
        CHECK (screenshot_path IS NULL OR length(trim(screenshot_path)) > 0)
      )`,
      `INSERT INTO trades_new (
        id, symbol, side, instrument, status, quantity_milli, multiplier,
        entry_price_cents, exit_price_cents, stop_price_cents, target_price_cents,
        fees_cents, opened_at, closed_at, notes, screenshot_path, underlying,
        option_type, strike_cents, expiration, created_at, updated_at
      )
      SELECT
        id, symbol, side, instrument, status, quantity_milli, multiplier,
        entry_price_cents, exit_price_cents, stop_price_cents, NULL,
        fees_cents, opened_at, closed_at, notes, NULL, NULL,
        option_type, strike_cents, expiration, created_at, updated_at
      FROM trades`,
      'DROP TABLE trades',
      'ALTER TABLE trades_new RENAME TO trades',
      'CREATE INDEX idx_trades_opened_at ON trades(opened_at)',
      'CREATE INDEX idx_trades_closed_at ON trades(closed_at)',
      "ALTER TABLE tags ADD COLUMN color TEXT NOT NULL DEFAULT '#6B8F71'",
      'ALTER TABLE tags ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))',
    ],
  },
  {
    version: 3,
    statements: [
      'ALTER TABLE rules ADD COLUMN position INTEGER NOT NULL DEFAULT 0',
      `UPDATE rules SET position = (
        SELECT COUNT(*) FROM rules AS earlier
        WHERE earlier.created_at < rules.created_at
          OR (earlier.created_at = rules.created_at AND earlier.id <= rules.id)
      ) - 1`,
    ],
  },
];
