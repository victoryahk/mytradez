import { migrate } from '../migrate';
import {
  archiveTag,
  insertTag,
  listActiveTags,
  listTagsForTrade,
  listTradeTagIds,
  recolorTag,
  renameTag,
  setTradeTags,
  tagWriteError,
} from '../tags';
import { deleteTrade, getTrade, insertTrade, listTrades, updateTrade } from '../trades';
import type { NewTrade } from '../types';
import { DEFAULT_TAG_COLOR } from '../validate';
import { openMemoryDatabase } from './memory';

function stock(overrides: Partial<NewTrade> = {}): NewTrade {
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
    openedAt: '2026-01-02T15:00:00.000Z',
    closedAt: null,
    notes: '',
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
    ...overrides,
  };
}

async function fresh() {
  const db = openMemoryDatabase();
  await migrate(db);
  return db;
}

describe('trade records', () => {
  it('lists newest first and round-trips target, screenshot, crypto, and other', async () => {
    const db = await fresh();
    const older = await insertTrade(db, stock({ openedAt: '2026-01-01T15:00:00.000Z' }));
    const newer = await insertTrade(
      db,
      stock({
        symbol: 'test',
        instrument: 'crypto',
        openedAt: '2026-01-05T18:00:00.000Z',
        targetPriceCents: 2200,
        screenshotPath: 'file:///screenshots/demo.jpg',
      }),
    );
    const middle = await insertTrade(
      db,
      stock({ symbol: 'DEMO', instrument: 'other', openedAt: '2026-01-03T18:00:00.000Z' }),
    );

    const listed = await listTrades(db);
    expect(listed.map((trade) => trade.id)).toEqual([newer.id, middle.id, older.id]);
    expect(listed[0]).toMatchObject({
      symbol: 'TEST',
      instrument: 'crypto',
      targetPriceCents: 2200,
      screenshotPath: 'file:///screenshots/demo.jpg',
      multiplier: 1,
    });

    const updated = await updateTrade(
      db,
      older.id,
      stock({
        notes: 'edited',
        status: 'closed',
        exitPriceCents: 1100,
        closedAt: '2026-01-02T15:00:00.000Z',
        stopPriceCents: 900,
      }),
    );
    expect(updated.status).toBe('closed');
    expect(updated.notes).toBe('edited');
    expect(await getTrade(db, older.id)).toMatchObject({ exitPriceCents: 1100 });

    await deleteTrade(db, newer.id);
    expect(await getTrade(db, newer.id)).toBeNull();
    await expect(deleteTrade(db, newer.id)).rejects.toThrow(/not found/i);
    await expect(insertTrade(db, stock({ screenshotPath: 'https://example.com/shot.png' }))).rejects.toThrow(
      /this device/i,
    );
  });

  it('stores an option with its underlying and the contract multiplier', async () => {
    const db = await fresh();
    const trade = await insertTrade(
      db,
      stock({
        symbol: 'test',
        instrument: 'option',
        multiplier: 100,
        underlying: ' demo ',
        optionType: 'call',
        strikeCents: 5000,
        expiration: '2026-06-19',
        quantity: 2,
        status: 'closed',
        exitPriceCents: 250,
        closedAt: '2026-01-03T15:00:00.000Z',
      }),
    );
    expect(trade).toMatchObject({
      symbol: 'TEST',
      underlying: 'DEMO',
      multiplier: 100,
      optionType: 'call',
      strikeCents: 5000,
      quantityMilli: 2000,
    });
    await expect(
      insertTrade(
        db,
        stock({
          instrument: 'option',
          multiplier: 100,
          optionType: 'put',
          strikeCents: 100,
          expiration: '2026-06-19',
        }),
      ),
    ).rejects.toThrow(/underlying/i);
  });
});

describe('tags on trades', () => {
  it('creates, renames, recolors, and archives without removing a tag from a trade', async () => {
    const db = await fresh();
    const trade = await insertTrade(db, stock());
    const bounce = await insertTag(db, '  Bounce  ');
    const drive = await insertTag(db, 'Open drive', '#7a9ebf');
    expect(bounce).toMatchObject({ name: 'Bounce', color: DEFAULT_TAG_COLOR, archived: false });
    expect(drive.color).toBe('#7A9EBF');

    const renamed = await renameTag(db, bounce.id, 'Bounce setup');
    expect(renamed.name).toBe('Bounce setup');
    const recolored = await recolorTag(db, bounce.id, '#c4786a');
    expect(recolored.color).toBe('#C4786A');

    await setTradeTags(db, trade.id, [bounce.id, drive.id, bounce.id]);
    await expect(insertTag(db, 'open drive')).rejects.toThrow('A tag with that name already exists');
    await expect(renameTag(db, drive.id, 'Bounce setup')).rejects.toThrow('A tag with that name already exists');
    await archiveTag(db, bounce.id);
    expect((await listActiveTags(db)).map((tag) => tag.id)).toEqual([drive.id]);
    const attached = await listTagsForTrade(db, trade.id);
    expect(attached.map((tag) => tag.name).sort()).toEqual(['Bounce setup', 'Open drive']);
    expect(attached.find((tag) => tag.id === bounce.id)?.archived).toBe(true);

    await setTradeTags(db, trade.id, [bounce.id]);
    expect((await listTagsForTrade(db, trade.id)).map((tag) => tag.id)).toEqual([bounce.id]);
    await expect(insertTag(db, 'bounce setup')).rejects.toThrow('A tag with that name is archived');
    await expect(renameTag(db, drive.id, 'BOUNCE SETUP')).rejects.toThrow('A tag with that name is archived');
    await expect(setTradeTags(db, trade.id, ['missing-tag'])).rejects.toThrow(/not in the journal/i);
    expect((await listTagsForTrade(db, trade.id)).map((tag) => tag.id)).toEqual([bounce.id]);

    await deleteTrade(db, trade.id);
    expect(await listTagsForTrade(db, trade.id)).toEqual([]);
    expect(await listActiveTags(db)).toHaveLength(1);
  });

  it('lists each trade and tag link', async () => {
    const db = await fresh();
    const trade = await insertTrade(db, stock());
    const other = await insertTrade(db, stock({ symbol: 'TEST' }));
    const tag = await insertTag(db, 'Bounce');
    await setTradeTags(db, trade.id, [tag.id]);
    expect(await listTradeTagIds(db)).toEqual([{ tradeId: trade.id, tagId: tag.id }]);
    await setTradeTags(db, other.id, []);
    expect(await listTradeTagIds(db)).toEqual([{ tradeId: trade.id, tagId: tag.id }]);
  });

  it('turns the web driver unique failure into a field error', () => {
    expect(tagWriteError(new Error('Error finalizing statement')).message).toBe(
      'A tag with that name already exists',
    );
    expect(tagWriteError(new Error('UNIQUE constraint failed: tags.name')).message).toBe(
      'A tag with that name already exists',
    );
    expect(tagWriteError(new Error('database is locked')).message).toBe('database is locked');
  });
});
