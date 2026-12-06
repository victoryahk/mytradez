import type { SQLiteDatabase } from 'expo-sqlite';

import { toNewTrade, type BotTradeDraft } from '../backup/botTrades';
import { insertTag, listTags } from './tags';
import { insertTradeAt } from './trades';
import type { Tag } from './types';

export async function mergeBotTrades(
  db: SQLiteDatabase,
  trades: readonly BotTradeDraft[],
  now = new Date(),
): Promise<{ added: number; skipped: number }> {
  const timestamp = now.toISOString();
  let added = 0;
  let skipped = 0;
  await db.withTransactionAsync(async () => {
    const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM trades');
    const existing = new Set(rows.map((row) => row.id));
    const tags = await listTags(db);
    const byName = new Map(tags.map((tag) => [tag.name.toLocaleLowerCase(), tag]));
    for (const trade of trades) {
      if (existing.has(trade.id)) {
        skipped += 1;
        continue;
      }
      await insertTradeAt(db, trade.id, toNewTrade(trade), timestamp);
      existing.add(trade.id);
      for (const name of trade.tags) {
        const tag = await tagForName(db, byName, name);
        await db.runAsync('INSERT INTO trade_tags (trade_id, tag_id) VALUES (?, ?)', [trade.id, tag.id]);
      }
      added += 1;
    }
  });
  return { added, skipped };
}

async function tagForName(
  db: SQLiteDatabase,
  byName: Map<string, Tag>,
  name: string,
): Promise<Tag> {
  const key = name.toLocaleLowerCase();
  const found = byName.get(key);
  if (found) {
    return found;
  }
  const created = await insertTag(db, name);
  byName.set(created.name.toLocaleLowerCase(), created);
  return created;
}
