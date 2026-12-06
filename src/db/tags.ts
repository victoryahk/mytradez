import type { SQLiteDatabase } from 'expo-sqlite';

import { rethrowAs } from './errors';
import { createId } from './ids';
import { mapTag, type TagRow } from './rows';
import type { Tag } from './types';
import { DEFAULT_TAG_COLOR, parseTagColor, parseTagName } from './validate';

const TAG_COLUMNS = 'id, name, color, archived, created_at';

export async function listTags(db: SQLiteDatabase): Promise<Tag[]> {
  const rows = await db.getAllAsync<TagRow>(
    `SELECT ${TAG_COLUMNS} FROM tags ORDER BY name`,
  );
  return rows.map(mapTag);
}

export async function listActiveTags(db: SQLiteDatabase): Promise<Tag[]> {
  const rows = await db.getAllAsync<TagRow>(
    `SELECT ${TAG_COLUMNS} FROM tags WHERE archived = 0 ORDER BY name`,
  );
  return rows.map(mapTag);
}

export async function insertTag(
  db: SQLiteDatabase,
  name: string,
  color: string = DEFAULT_TAG_COLOR,
): Promise<Tag> {
  const parsed = parseTagName(name);
  const parsedColor = parseTagColor(color);
  await assertTagNameAvailable(db, parsed);
  const id = createId();
  try {
    await db.runAsync(
      'INSERT INTO tags (id, name, color, archived, created_at) VALUES (?, ?, ?, 0, ?)',
      [id, parsed, parsedColor, new Date().toISOString()],
    );
  } catch (error) {
    throw tagWriteError(error);
  }
  return requireTag(db, id);
}

export async function renameTag(db: SQLiteDatabase, id: string, name: string): Promise<Tag> {
  const parsed = parseTagName(name);
  const existing = await getTag(db, id);
  if (!existing) {
    throw new Error('Tag not found');
  }
  await assertTagNameAvailable(db, parsed, id);
  try {
    await db.runAsync('UPDATE tags SET name = ? WHERE id = ?', [parsed, id]);
  } catch (error) {
    throw tagWriteError(error);
  }
  return requireTag(db, id);
}

export async function recolorTag(db: SQLiteDatabase, id: string, color: string): Promise<Tag> {
  const parsedColor = parseTagColor(color);
  const existing = await getTag(db, id);
  if (!existing) {
    throw new Error('Tag not found');
  }
  await db.runAsync('UPDATE tags SET color = ? WHERE id = ?', [parsedColor, id]);
  return requireTag(db, id);
}

export async function archiveTag(db: SQLiteDatabase, id: string): Promise<Tag> {
  const result = await db.runAsync('UPDATE tags SET archived = 1 WHERE id = ?', [id]);
  if (result.changes === 0) {
    throw new Error('Tag not found');
  }
  return requireTag(db, id);
}

export async function deleteTag(db: SQLiteDatabase, id: string): Promise<void> {
  const result = await db.runAsync('DELETE FROM tags WHERE id = ?', [id]);
  if (result.changes === 0) {
    throw new Error('Tag not found');
  }
}

export async function listTradeTagIds(
  db: SQLiteDatabase,
): Promise<{ tradeId: string; tagId: string }[]> {
  const rows = await db.getAllAsync<{ trade_id: string; tag_id: string }>(
    'SELECT trade_id, tag_id FROM trade_tags',
  );
  return rows.map((row) => ({ tradeId: row.trade_id, tagId: row.tag_id }));
}

export async function listTagsForTrade(db: SQLiteDatabase, tradeId: string): Promise<Tag[]> {
  const rows = await db.getAllAsync<TagRow>(
    `SELECT tags.id, tags.name, tags.color, tags.archived, tags.created_at
     FROM tags
     INNER JOIN trade_tags ON trade_tags.tag_id = tags.id
     WHERE trade_tags.trade_id = ?
     ORDER BY tags.name`,
    [tradeId],
  );
  return rows.map(mapTag);
}

export async function setTradeTags(
  db: SQLiteDatabase,
  tradeId: string,
  tagIds: readonly string[],
): Promise<void> {
  const uniqueIds = [...new Set(tagIds)];
  if (uniqueIds.some((id) => id.trim().length === 0)) {
    throw new Error('Tag id cannot be empty');
  }
  const trade = await db.getFirstAsync<{ id: string }>('SELECT id FROM trades WHERE id = ?', [
    tradeId,
  ]);
  if (!trade) {
    throw new Error('Trade not found');
  }
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM trade_tags WHERE trade_id = ?', [tradeId]);
    for (const tagId of uniqueIds) {
      try {
        await db.runAsync('INSERT INTO trade_tags (trade_id, tag_id) VALUES (?, ?)', [
          tradeId,
          tagId,
        ]);
      } catch (error) {
        rethrowAs(error, 'One of those tags is not in the journal', /foreign key/i);
      }
    }
  });
}

export function tagWriteError(error: unknown): Error {
  if (error instanceof Error && (/unique/i.test(error.message) || /finalizing statement/i.test(error.message))) {
    return new Error('A tag with that name already exists');
  }
  if (error instanceof Error) {
    return error;
  }
  return new Error('The tag could not be saved');
}

async function assertTagNameAvailable(
  db: SQLiteDatabase,
  name: string,
  exceptId?: string,
): Promise<void> {
  const existing = await db.getFirstAsync<TagRow>(`SELECT ${TAG_COLUMNS} FROM tags WHERE name = ?`, [
    name,
  ]);
  if (!existing || existing.id === exceptId) {
    return;
  }
  if (existing.archived === 1) {
    throw new Error('A tag with that name is archived');
  }
  throw new Error('A tag with that name already exists');
}

async function getTag(db: SQLiteDatabase, id: string): Promise<Tag | null> {
  const row = await db.getFirstAsync<TagRow>(
    `SELECT ${TAG_COLUMNS} FROM tags WHERE id = ?`,
    [id],
  );
  return row ? mapTag(row) : null;
}

async function requireTag(db: SQLiteDatabase, id: string): Promise<Tag> {
  const tag = await getTag(db, id);
  if (!tag) {
    throw new Error('Tag not found');
  }
  return tag;
}
