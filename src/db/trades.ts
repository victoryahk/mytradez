import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from './ids';
import { mapTrade, type TradeRow } from './rows';
import { TRADE_COLUMNS } from './tradeSql';
import type { NewTrade, Trade } from './types';
import { parseTradeInput } from './validate';

export async function listTrades(db: SQLiteDatabase): Promise<Trade[]> {
  const rows = await db.getAllAsync<TradeRow>(
    `SELECT ${TRADE_COLUMNS} FROM trades ORDER BY opened_at DESC, id ASC`,
  );
  return rows.map(mapTrade);
}

export async function getTrade(db: SQLiteDatabase, id: string): Promise<Trade | null> {
  const row = await db.getFirstAsync<TradeRow>(
    `SELECT ${TRADE_COLUMNS} FROM trades WHERE id = ?`,
    [id],
  );
  return row ? mapTrade(row) : null;
}

export async function insertTrade(db: SQLiteDatabase, input: NewTrade): Promise<Trade> {
  return insertTradeAt(db, createId(), input, new Date().toISOString());
}

export async function insertTradeAt(
  db: SQLiteDatabase,
  id: string,
  input: NewTrade,
  timestamp: string,
): Promise<Trade> {
  const parsed = parseTradeInput(input);
  await db.runAsync(
    `INSERT INTO trades (
      id, symbol, side, instrument, status, quantity_milli, multiplier,
      entry_price_cents, exit_price_cents, stop_price_cents, target_price_cents, fees_cents,
      opened_at, closed_at, notes, screenshot_path, underlying, option_type, strike_cents,
      expiration, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      parsed.symbol,
      parsed.side,
      parsed.instrument,
      parsed.status,
      parsed.quantityMilli,
      parsed.multiplier,
      parsed.entryPriceCents,
      parsed.exitPriceCents,
      parsed.stopPriceCents,
      parsed.targetPriceCents,
      parsed.feesCents,
      parsed.openedAt,
      parsed.closedAt,
      parsed.notes,
      parsed.screenshotPath,
      parsed.underlying,
      parsed.optionType,
      parsed.strikeCents,
      parsed.expiration,
      timestamp,
      timestamp,
    ],
  );
  return requireTrade(db, id);
}

export async function updateTrade(db: SQLiteDatabase, id: string, input: NewTrade): Promise<Trade> {
  const existing = await getTrade(db, id);
  if (!existing) {
    throw new Error('Trade not found');
  }
  const parsed = parseTradeInput(input);
  await db.runAsync(
    `UPDATE trades SET
      symbol = ?, side = ?, instrument = ?, status = ?, quantity_milli = ?, multiplier = ?,
      entry_price_cents = ?, exit_price_cents = ?, stop_price_cents = ?, target_price_cents = ?,
      fees_cents = ?, opened_at = ?, closed_at = ?, notes = ?, screenshot_path = ?, underlying = ?,
      option_type = ?, strike_cents = ?, expiration = ?, updated_at = ?
    WHERE id = ?`,
    [
      parsed.symbol,
      parsed.side,
      parsed.instrument,
      parsed.status,
      parsed.quantityMilli,
      parsed.multiplier,
      parsed.entryPriceCents,
      parsed.exitPriceCents,
      parsed.stopPriceCents,
      parsed.targetPriceCents,
      parsed.feesCents,
      parsed.openedAt,
      parsed.closedAt,
      parsed.notes,
      parsed.screenshotPath,
      parsed.underlying,
      parsed.optionType,
      parsed.strikeCents,
      parsed.expiration,
      new Date().toISOString(),
      id,
    ],
  );
  return requireTrade(db, id);
}

export async function deleteTrade(db: SQLiteDatabase, id: string): Promise<void> {
  const result = await db.runAsync('DELETE FROM trades WHERE id = ?', [id]);
  if (result.changes === 0) {
    throw new Error('Trade not found');
  }
}

async function requireTrade(db: SQLiteDatabase, id: string): Promise<Trade> {
  const trade = await getTrade(db, id);
  if (!trade) {
    throw new Error('Trade not found');
  }
  return trade;
}
