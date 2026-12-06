import { migrate } from '../migrate';
import { MIGRATIONS } from '../migrations';
import {
  archiveRule,
  clearTradeRuleCheck,
  insertRule,
  listRuleChecksForTrade,
  listRules,
  reorderRules,
  setTradeRuleCheck,
  updateRule,
} from '../rules';
import { insertTrade } from '../trades';
import type { NewTrade } from '../types';
import { openMemoryDatabase } from './memory';

const NOW = '2026-01-01T14:00:00.000Z';
const LATER = '2026-01-02T14:00:00.000Z';

function stock(): NewTrade {
  return {
    symbol: 'DEMO',
    side: 'long',
    instrument: 'stock',
    status: 'open',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 1000,
    exitPriceCents: null,
    stopPriceCents: null,
    targetPriceCents: null,
    feesCents: 0,
    openedAt: NOW,
    closedAt: null,
    notes: '',
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
  };
}

async function fresh() {
  const db = openMemoryDatabase();
  await migrate(db);
  return db;
}

describe('rules', () => {
  it('creates, renames, reorders, and archives rules', async () => {
    const db = await fresh();
    const first = await insertRule(db, { name: ' Stop set ', description: '', active: true });
    const second = await insertRule(db, { name: 'Size capped', description: '', active: true });
    expect(first.position).toBe(0);
    expect(second.position).toBe(1);

    const renamed = await updateRule(db, first.id, { name: 'Stop recorded', description: '', active: true });
    expect(renamed.name).toBe('Stop recorded');

    await reorderRules(db, [second.id, first.id]);
    expect((await listRules(db)).map((rule) => rule.id)).toEqual([second.id, first.id]);

    const archived = await archiveRule(db, second.id);
    expect(archived.active).toBe(false);
    expect((await listRules(db)).filter((rule) => rule.active).map((rule) => rule.id)).toEqual([first.id]);
  });

  it('stores followed, broken, and unset on a trade', async () => {
    const db = await fresh();
    const trade = await insertTrade(db, stock());
    const rule = await insertRule(db, { name: 'Stop recorded', description: '', active: true });
    await setTradeRuleCheck(db, trade.id, rule.id, true);
    await setTradeRuleCheck(db, trade.id, rule.id, false);
    expect(await listRuleChecksForTrade(db, trade.id)).toEqual([
      { tradeId: trade.id, ruleId: rule.id, followed: false },
    ]);
    await clearTradeRuleCheck(db, trade.id, rule.id);
    expect(await listRuleChecksForTrade(db, trade.id)).toEqual([]);
  });
});

describe('rules migration v3', () => {
  it('gives existing rules a stable order and keeps their checks', async () => {
    const db = openMemoryDatabase();
    const throughV2 = MIGRATIONS.filter((migration) => migration.version <= 2);
    await migrate(db, throughV2);
    await db.runAsync(
      `INSERT INTO rules (id, name, description, active, created_at, updated_at)
       VALUES ('rule-a', 'First', '', 1, ?, ?)`,
      [NOW, NOW],
    );
    await db.runAsync(
      `INSERT INTO rules (id, name, description, active, created_at, updated_at)
       VALUES ('rule-b', 'Second', '', 1, ?, ?)`,
      [LATER, LATER],
    );
    await db.runAsync(
      `INSERT INTO trades (
        id, symbol, side, instrument, status, quantity_milli, multiplier,
        entry_price_cents, exit_price_cents, stop_price_cents, target_price_cents, fees_cents,
        opened_at, closed_at, notes, screenshot_path, underlying, option_type, strike_cents,
        expiration, created_at, updated_at
      ) VALUES ('trade-1', 'TEST', 'long', 'stock', 'open', 1000, 1, 1000, NULL, NULL, NULL, 0, ?, NULL, '', NULL, NULL, NULL, NULL, NULL, ?, ?)`,
      [NOW, NOW, NOW],
    );
    await db.runAsync(
      'INSERT INTO trade_rule_checks (trade_id, rule_id, followed) VALUES (?, ?, 1)',
      ['trade-1', 'rule-a'],
    );

    await migrate(db);
    const rules = await listRules(db);
    expect(rules.map((rule) => [rule.id, rule.position])).toEqual([
      ['rule-a', 0],
      ['rule-b', 1],
    ]);
    expect(await listRuleChecksForTrade(db, 'trade-1')).toEqual([
      { tradeId: 'trade-1', ruleId: 'rule-a', followed: true },
    ]);
    const versions = await db.getAllAsync<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version',
    );
    expect(versions.map((row) => row.version)).toEqual([1, 2, 3]);
  });
});
