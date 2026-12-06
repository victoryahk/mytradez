import type { SQLiteDatabase } from 'expo-sqlite';

import { parseJournalBackup, serializeJournal, type JournalBackup, type JournalRecords } from '../backup/journal';
import { APP_LOCK_PREFERENCE_KEY, getPreference } from './preferences';
import { listRules } from './rules';
import { mapRuleCheck, type TradeRuleCheckRow } from './rows';
import { listTags, listTradeTagIds } from './tags';
import { listTrades } from './trades';

export async function loadJournal(db: SQLiteDatabase): Promise<JournalRecords> {
  const [trades, tags, rules, tradeTags, checkRows, preferences] = await Promise.all([
    listTrades(db),
    listTags(db),
    listRules(db),
    listTradeTagIds(db),
    db.getAllAsync<TradeRuleCheckRow>('SELECT trade_id, rule_id, followed FROM trade_rule_checks'),
    db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM preferences ORDER BY key'),
  ]);
  return {
    trades,
    tags,
    rules,
    tradeTags,
    tradeRuleChecks: checkRows.map(mapRuleCheck),
    preferences,
  };
}

export async function replaceJournal(db: SQLiteDatabase, backup: JournalBackup): Promise<void> {
  const parsed = parseJournalBackup(serializeJournal(backup, backup.exportedAt));
  const appLock = await getPreference(db, APP_LOCK_PREFERENCE_KEY);
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM trade_rule_checks');
    await db.runAsync('DELETE FROM trade_tags');
    await db.runAsync('DELETE FROM trades');
    await db.runAsync('DELETE FROM rules');
    await db.runAsync('DELETE FROM tags');
    await db.runAsync('DELETE FROM preferences');
    for (const tag of parsed.tags) {
      await db.runAsync(
        'INSERT INTO tags (id, name, color, archived, created_at) VALUES (?, ?, ?, ?, ?)',
        [tag.id, tag.name, tag.color, tag.archived ? 1 : 0, tag.createdAt],
      );
    }
    for (const rule of parsed.rules) {
      await db.runAsync(
        `INSERT INTO rules (id, name, description, active, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [rule.id, rule.name, rule.description, rule.active ? 1 : 0, rule.position, rule.createdAt, rule.updatedAt],
      );
    }
    for (const trade of parsed.trades) {
      await db.runAsync(
        `INSERT INTO trades (
          id, symbol, side, instrument, status, quantity_milli, multiplier,
          entry_price_cents, exit_price_cents, stop_price_cents, target_price_cents, fees_cents,
          opened_at, closed_at, notes, screenshot_path, underlying, option_type, strike_cents,
          expiration, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          trade.id,
          trade.symbol,
          trade.side,
          trade.instrument,
          trade.status,
          trade.quantityMilli,
          trade.multiplier,
          trade.entryPriceCents,
          trade.exitPriceCents,
          trade.stopPriceCents,
          trade.targetPriceCents,
          trade.feesCents,
          trade.openedAt,
          trade.closedAt,
          trade.notes,
          trade.screenshotPath,
          trade.underlying,
          trade.optionType,
          trade.strikeCents,
          trade.expiration,
          trade.createdAt,
          trade.updatedAt,
        ],
      );
    }
    for (const link of parsed.tradeTags) {
      await db.runAsync('INSERT INTO trade_tags (trade_id, tag_id) VALUES (?, ?)', [link.tradeId, link.tagId]);
    }
    for (const check of parsed.tradeRuleChecks) {
      await db.runAsync('INSERT INTO trade_rule_checks (trade_id, rule_id, followed) VALUES (?, ?, ?)', [
        check.tradeId,
        check.ruleId,
        check.followed ? 1 : 0,
      ]);
    }
    for (const preference of parsed.preferences) {
      await db.runAsync('INSERT INTO preferences (key, value) VALUES (?, ?)', [preference.key, preference.value]);
    }
    if (appLock != null) {
      await db.runAsync('INSERT INTO preferences (key, value) VALUES (?, ?)', [APP_LOCK_PREFERENCE_KEY, appLock]);
    }
  });
}
