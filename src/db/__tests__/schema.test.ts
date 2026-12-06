import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../migrations';
import { TRADE_COLUMNS } from '../tradeSql';

function openSchema(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const migration of MIGRATIONS) {
    if (migration.foreignKeys === 'off') {
      db.exec('PRAGMA foreign_keys = OFF');
    }
    for (const statement of migration.statements) {
      db.exec(statement);
    }
    if (migration.foreignKeys === 'off') {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }
  return db;
}

const NOW = '2026-01-01T14:00:00.000Z';

function insertStock(db: DatabaseSync, id: string, status: 'open' | 'closed'): void {
  db.prepare(
    `INSERT INTO trades (
      id, symbol, side, instrument, status, quantity_milli, multiplier,
      entry_price_cents, exit_price_cents, stop_price_cents, fees_cents,
      opened_at, closed_at, notes, option_type, strike_cents, expiration,
      created_at, updated_at
    ) VALUES (?, 'DEMO', 'long', 'stock', ?, 1000, 1, 1000, ?, NULL, 0, ?, ?, '', NULL, NULL, NULL, ?, ?)`,
  ).run(
    id,
    status,
    status === 'closed' ? 1100 : null,
    NOW,
    status === 'closed' ? '2026-01-02T15:00:00.000Z' : null,
    NOW,
    NOW,
  );
}

describe('journal schema', () => {
  it('stores a stock, an option, a tag, a rule, and a preference', () => {
    const db = openSchema();
    insertStock(db, 'stock-1', 'closed');
    db.prepare(
      `INSERT INTO trades (
        id, symbol, side, instrument, status, quantity_milli, multiplier,
        entry_price_cents, exit_price_cents, stop_price_cents, fees_cents,
        opened_at, closed_at, notes, option_type, strike_cents, expiration,
        created_at, updated_at
      ) VALUES ('opt-1', 'TEST', 'short', 'option', 'open', 2000, 100, 250, NULL, 400, 65, ?, NULL, '', 'put', 5000, '2026-03-20', ?, ?)`,
    ).run(NOW, NOW, NOW);
    db.prepare('INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)').run('tag-1', 'Setup', NOW);
    db.prepare('INSERT INTO trade_tags (trade_id, tag_id) VALUES (?, ?)').run('stock-1', 'tag-1');
    db.prepare(
      'INSERT INTO rules (id, name, description, active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)',
    ).run('rule-1', 'Wait', '', NOW, NOW);
    db.prepare('INSERT INTO trade_rule_checks (trade_id, rule_id, followed) VALUES (?, ?, 1)').run(
      'stock-1',
      'rule-1',
    );
    db.prepare('INSERT INTO preferences (key, value) VALUES (?, ?)').run('theme', 'dark');

    const stock = db.prepare(`SELECT ${TRADE_COLUMNS} FROM trades WHERE id = ?`).get('stock-1');
    expect(stock).toMatchObject({
      symbol: 'DEMO',
      side: 'long',
      instrument: 'stock',
      status: 'closed',
      quantity_milli: 1000,
      multiplier: 1,
      entry_price_cents: 1000,
      exit_price_cents: 1100,
    });
    const option = db.prepare('SELECT option_type, strike_cents FROM trades WHERE id = ?').get('opt-1');
    expect(option).toEqual({ option_type: 'put', strike_cents: 5000 });
    expect(db.prepare('SELECT value FROM preferences WHERE key = ?').get('theme')).toEqual({
      value: 'dark',
    });
  });

  it('rejects an open trade with an exit and a stock with a strike', () => {
    const db = openSchema();
    expect(() => insertStock(db, 'bad-open', 'open')).not.toThrow();
    expect(() =>
      db
        .prepare(
          `UPDATE trades SET exit_price_cents = 1100 WHERE id = 'bad-open'`,
        )
        .run(),
    ).toThrow();
    expect(() =>
      db
        .prepare(
          `INSERT INTO trades (
            id, symbol, side, instrument, status, quantity_milli, multiplier,
            entry_price_cents, exit_price_cents, stop_price_cents, fees_cents,
            opened_at, closed_at, notes, option_type, strike_cents, expiration,
            created_at, updated_at
          ) VALUES ('bad-stock', 'DEMO', 'long', 'stock', 'open', 1000, 1, 1000, NULL, NULL, 0, ?, NULL, '', NULL, 100, NULL, ?, ?)`,
        )
        .run(NOW, NOW, NOW),
    ).toThrow();
  });

  it('cascades trade links and enforces tag identity', () => {
    const db = openSchema();
    insertStock(db, 'stock-1', 'closed');
    db.prepare('INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)').run('tag-1', 'Focus', NOW);
    db.prepare('INSERT INTO trade_tags (trade_id, tag_id) VALUES (?, ?)').run('stock-1', 'tag-1');
    db.prepare(
      'INSERT INTO rules (id, name, description, active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)',
    ).run('rule-1', 'Wait', '', NOW, NOW);
    db.prepare('INSERT INTO trade_rule_checks (trade_id, rule_id, followed) VALUES (?, ?, 0)').run(
      'stock-1',
      'rule-1',
    );

    expect(() =>
      db.prepare('INSERT INTO trade_tags (trade_id, tag_id) VALUES (?, ?)').run('stock-1', 'missing'),
    ).toThrow();
    expect(() =>
      db.prepare('INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)').run('tag-2', 'focus', NOW),
    ).toThrow();

    const deleted = db.prepare('DELETE FROM trades WHERE id = ?').run('stock-1');
    expect(deleted.changes).toBe(1);
    expect(db.prepare('SELECT COUNT(*) AS n FROM trade_tags').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM trade_rule_checks').get()).toEqual({ n: 0 });
  });
});
