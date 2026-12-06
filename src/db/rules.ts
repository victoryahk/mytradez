import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from './ids';
import { mapRule, mapRuleCheck, type RuleRow, type TradeRuleCheckRow } from './rows';
import type { NewRule, Rule, TradeRuleCheck } from './types';
import { parseRuleInput } from './validate';

const RULE_COLUMNS = 'id, name, description, active, position, created_at, updated_at';

export async function listRules(db: SQLiteDatabase): Promise<Rule[]> {
  const rows = await db.getAllAsync<RuleRow>(
    `SELECT ${RULE_COLUMNS} FROM rules ORDER BY position ASC, id ASC`,
  );
  return rows.map(mapRule);
}

export async function insertRule(db: SQLiteDatabase, input: NewRule): Promise<Rule> {
  const parsed = parseRuleInput(input);
  const id = createId();
  const timestamp = new Date().toISOString();
  const next = await db.getFirstAsync<{ position: number }>(
    'SELECT COALESCE(MAX(position), -1) + 1 AS position FROM rules',
  );
  await db.runAsync(
    `INSERT INTO rules (id, name, description, active, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, parsed.name, parsed.description, parsed.active ? 1 : 0, next?.position ?? 0, timestamp, timestamp],
  );
  return requireRule(db, id);
}

export async function updateRule(db: SQLiteDatabase, id: string, input: NewRule): Promise<Rule> {
  const existing = await getRule(db, id);
  if (!existing) {
    throw new Error('Rule not found');
  }
  const parsed = parseRuleInput(input);
  await db.runAsync(
    `UPDATE rules SET name = ?, description = ?, active = ?, updated_at = ? WHERE id = ?`,
    [parsed.name, parsed.description, parsed.active ? 1 : 0, new Date().toISOString(), id],
  );
  return requireRule(db, id);
}

export async function archiveRule(db: SQLiteDatabase, id: string): Promise<Rule> {
  const existing = await getRule(db, id);
  if (!existing) {
    throw new Error('Rule not found');
  }
  await db.runAsync('UPDATE rules SET active = 0, updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    id,
  ]);
  return requireRule(db, id);
}

export async function reorderRules(db: SQLiteDatabase, orderedIds: readonly string[]): Promise<void> {
  const unique = [...new Set(orderedIds)];
  if (unique.length !== orderedIds.length || unique.some((id) => id.trim().length === 0)) {
    throw new Error('Rule order has a duplicate or an empty id');
  }
  await db.withTransactionAsync(async () => {
    for (let index = 0; index < unique.length; index += 1) {
      const result = await db.runAsync('UPDATE rules SET position = ? WHERE id = ?', [index, unique[index]]);
      if (result.changes === 0) {
        throw new Error('Rule not found');
      }
    }
  });
}

export async function deleteRule(db: SQLiteDatabase, id: string): Promise<void> {
  const result = await db.runAsync('DELETE FROM rules WHERE id = ?', [id]);
  if (result.changes === 0) {
    throw new Error('Rule not found');
  }
}

export async function listRuleChecksForTrade(
  db: SQLiteDatabase,
  tradeId: string,
): Promise<TradeRuleCheck[]> {
  const rows = await db.getAllAsync<TradeRuleCheckRow>(
    `SELECT trade_id, rule_id, followed FROM trade_rule_checks
     WHERE trade_id = ? ORDER BY rule_id ASC`,
    [tradeId],
  );
  return rows.map(mapRuleCheck);
}

export async function setTradeRuleCheck(
  db: SQLiteDatabase,
  tradeId: string,
  ruleId: string,
  followed: boolean,
): Promise<void> {
  if (typeof followed !== 'boolean') {
    throw new Error('Followed must be true or false');
  }
  await db.runAsync(
    `INSERT INTO trade_rule_checks (trade_id, rule_id, followed) VALUES (?, ?, ?)
     ON CONFLICT(trade_id, rule_id) DO UPDATE SET followed = excluded.followed`,
    [tradeId, ruleId, followed ? 1 : 0],
  );
}

export async function clearTradeRuleCheck(
  db: SQLiteDatabase,
  tradeId: string,
  ruleId: string,
): Promise<void> {
  await db.runAsync('DELETE FROM trade_rule_checks WHERE trade_id = ? AND rule_id = ?', [
    tradeId,
    ruleId,
  ]);
}

async function getRule(db: SQLiteDatabase, id: string): Promise<Rule | null> {
  const row = await db.getFirstAsync<RuleRow>(
    `SELECT ${RULE_COLUMNS} FROM rules WHERE id = ?`,
    [id],
  );
  return row ? mapRule(row) : null;
}

async function requireRule(db: SQLiteDatabase, id: string): Promise<Rule> {
  const rule = await getRule(db, id);
  if (!rule) {
    throw new Error('Rule not found');
  }
  return rule;
}
