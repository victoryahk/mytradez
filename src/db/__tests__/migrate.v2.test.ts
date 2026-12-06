import { MIGRATIONS } from '../migrations';
import { migrate } from '../migrate';
import { DEFAULT_TAG_COLOR } from '../validate';
import { openMemoryDatabase } from './memory';

const NOW = '2026-01-01T14:00:00.000Z';
const LATER = '2026-01-02T15:00:00.000Z';

async function applyVersion1(): Promise<ReturnType<typeof openMemoryDatabase>> {
  const db = openMemoryDatabase();
  const initial = MIGRATIONS[0];
  if (!initial || initial.version !== 1) {
    throw new Error('Missing version 1 migration');
  }
  await db.execAsync('PRAGMA foreign_keys = ON');
  await db.execAsync(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY NOT NULL,
    applied_at TEXT NOT NULL
  )`);
  for (const statement of initial.statements) {
    await db.execAsync(statement);
  }
  await db.runAsync('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [1, NOW]);
  await db.runAsync(
    `INSERT INTO trades (
      id, symbol, side, instrument, status, quantity_milli, multiplier,
      entry_price_cents, exit_price_cents, stop_price_cents, fees_cents,
      opened_at, closed_at, notes, option_type, strike_cents, expiration,
      created_at, updated_at
    ) VALUES ('stock-1', 'DEMO', 'long', 'stock', 'closed', 1000, 1, 5000, 5500, NULL, 0, ?, ?, '', NULL, NULL, NULL, ?, ?)`,
    [NOW, LATER, NOW, NOW],
  );
  await db.runAsync(
    `INSERT INTO trades (
      id, symbol, side, instrument, status, quantity_milli, multiplier,
      entry_price_cents, exit_price_cents, stop_price_cents, fees_cents,
      opened_at, closed_at, notes, option_type, strike_cents, expiration,
      created_at, updated_at
    ) VALUES ('opt-1', 'TEST', 'short', 'option', 'open', 2000, 100, 250, NULL, 400, 65, ?, NULL, '', 'put', 5000, '2026-03-20', ?, ?)`,
    [NOW, NOW, NOW],
  );
  await db.runAsync('INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)', ['tag-1', 'Setup', NOW]);
  await db.runAsync('INSERT INTO trade_tags (trade_id, tag_id) VALUES (?, ?)', ['stock-1', 'tag-1']);
  await db.runAsync(
    'INSERT INTO rules (id, name, description, active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)',
    ['rule-1', 'Wait', '', NOW, NOW],
  );
  await db.runAsync('INSERT INTO trade_rule_checks (trade_id, rule_id, followed) VALUES (?, ?, 1)', [
    'stock-1',
    'rule-1',
  ]);
  await db.runAsync('INSERT INTO preferences (key, value) VALUES (?, ?)', ['theme', 'dark']);
  return db;
}

describe('schema v2', () => {
  it('creates version 2 on a fresh database and can store the new fields', async () => {
    const db = openMemoryDatabase();
    await migrate(db);
    await migrate(db);
    const versions = await db.getAllAsync<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version',
    );
    expect(versions).toEqual([{ version: 1 }, { version: 2 }, { version: 3 }]);
    expect(MIGRATIONS[1]?.statements.some((statement) => statement.includes(DEFAULT_TAG_COLOR))).toBe(
      true,
    );

    const tradeColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(trades)');
    expect(tradeColumns.map((column) => column.name)).toEqual(
      expect.arrayContaining(['target_price_cents', 'screenshot_path', 'underlying']),
    );
    const tagColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(tags)');
    expect(tagColumns.map((column) => column.name)).toEqual(expect.arrayContaining(['color', 'archived']));

    await db.runAsync(
      `INSERT INTO trades (
        id, symbol, side, instrument, status, quantity_milli, multiplier,
        entry_price_cents, exit_price_cents, stop_price_cents, target_price_cents, fees_cents,
        opened_at, closed_at, notes, screenshot_path, underlying, option_type, strike_cents, expiration,
        created_at, updated_at
      ) VALUES ('crypto-1', 'DEMO', 'long', 'crypto', 'open', 1500, 1, 100, NULL, NULL, 250, 0, ?, NULL, '', 'file:///shot.jpg', NULL, NULL, NULL, NULL, ?, ?)`,
      [NOW, NOW, NOW],
    );
    await db.runAsync(
      `INSERT INTO trades (
        id, symbol, side, instrument, status, quantity_milli, multiplier,
        entry_price_cents, exit_price_cents, stop_price_cents, target_price_cents, fees_cents,
        opened_at, closed_at, notes, screenshot_path, underlying, option_type, strike_cents, expiration,
        created_at, updated_at
      ) VALUES ('other-1', 'TEST', 'short', 'other', 'open', 1000, 1, 100, NULL, NULL, NULL, 0, ?, NULL, '', NULL, NULL, NULL, NULL, NULL, ?, ?)`,
      [NOW, NOW, NOW],
    );
    const crypto = await db.getFirstAsync<{ instrument: string; target_price_cents: number; screenshot_path: string }>(
      'SELECT instrument, target_price_cents, screenshot_path FROM trades WHERE id = ?',
      ['crypto-1'],
    );
    expect(crypto).toEqual({
      instrument: 'crypto',
      target_price_cents: 250,
      screenshot_path: 'file:///shot.jpg',
    });

    await expect(
      db.runAsync(
        `INSERT INTO trades (
          id, symbol, side, instrument, status, quantity_milli, multiplier,
          entry_price_cents, exit_price_cents, stop_price_cents, target_price_cents, fees_cents,
          opened_at, closed_at, notes, screenshot_path, underlying, option_type, strike_cents, expiration,
          created_at, updated_at
        ) VALUES ('bad', 'DEMO', 'long', 'stock', 'open', 1000, 1, 100, NULL, NULL, NULL, 0, ?, NULL, '', NULL, 'TEST', NULL, NULL, NULL, ?, ?)`,
        [NOW, NOW, NOW],
      ),
    ).rejects.toThrow();

    const keys = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys');
    expect(keys).toEqual({ foreign_keys: 1 });
  });

  it('upgrades a v1 database without dropping trades, tags, or rule checks', async () => {
    const db = await applyVersion1();
    await migrate(db);
    await migrate(db);

    const versions = await db.getAllAsync<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version',
    );
    expect(versions).toEqual([{ version: 1 }, { version: 2 }, { version: 3 }]);

    const stock = await db.getFirstAsync<{
      symbol: string;
      target_price_cents: number | null;
      screenshot_path: string | null;
      underlying: string | null;
      exit_price_cents: number;
    }>('SELECT symbol, target_price_cents, screenshot_path, underlying, exit_price_cents FROM trades WHERE id = ?', [
      'stock-1',
    ]);
    expect(stock).toEqual({
      symbol: 'DEMO',
      target_price_cents: null,
      screenshot_path: null,
      underlying: null,
      exit_price_cents: 5500,
    });
    const option = await db.getFirstAsync<{ option_type: string; underlying: string | null }>(
      'SELECT option_type, underlying FROM trades WHERE id = ?',
      ['opt-1'],
    );
    expect(option).toEqual({ option_type: 'put', underlying: null });

    const tag = await db.getFirstAsync<{ name: string; color: string; archived: number }>(
      'SELECT name, color, archived FROM tags WHERE id = ?',
      ['tag-1'],
    );
    expect(tag).toEqual({ name: 'Setup', color: DEFAULT_TAG_COLOR, archived: 0 });
    expect(await db.getFirstAsync('SELECT trade_id, tag_id FROM trade_tags')).toEqual({
      trade_id: 'stock-1',
      tag_id: 'tag-1',
    });
    expect(await db.getFirstAsync('SELECT followed FROM trade_rule_checks WHERE trade_id = ?', ['stock-1'])).toEqual({
      followed: 1,
    });
    expect(await db.getFirstAsync('SELECT value FROM preferences WHERE key = ?', ['theme'])).toEqual({
      value: 'dark',
    });

    await db.runAsync('DELETE FROM trades WHERE id = ?', ['stock-1']);
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM trade_tags')).toEqual({ n: 0 });
    expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM trade_rule_checks')).toEqual({ n: 0 });
    expect(await db.getFirstAsync('SELECT id FROM trades WHERE id = ?', ['opt-1'])).toEqual({ id: 'opt-1' });
  });
});
