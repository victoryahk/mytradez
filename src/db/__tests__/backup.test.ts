import { parseJournalBackup, serializeJournal, type JournalRecords } from '../../backup/journal';
import { replaceJournal, loadJournal } from '../backup';
import { migrate } from '../migrate';
import { APP_LOCK_PREFERENCE_KEY, getPreference, THEME_PREFERENCE_KEY, setPreference } from '../preferences';
import { insertTag, setTradeTags } from '../tags';
import { insertTrade } from '../trades';
import type { NewTrade } from '../types';
import { openMemoryDatabase } from './memory';

function stock(overrides: Partial<NewTrade> = {}): NewTrade {
  return {
    symbol: 'DEMO',
    side: 'long',
    instrument: 'stock',
    status: 'closed',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 1000,
    exitPriceCents: 1200,
    stopPriceCents: null,
    targetPriceCents: null,
    feesCents: 0,
    openedAt: '2026-03-01T15:00:00.000Z',
    closedAt: '2026-03-01T16:00:00.000Z',
    notes: '',
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
    ...overrides,
  };
}

function backup(overrides: Partial<JournalRecords> = {}) {
  const records: JournalRecords = {
    trades: [
      {
        id: 'trade-new',
        symbol: 'TEST',
        side: 'short',
        instrument: 'stock',
        status: 'open',
        quantityMilli: 1500,
        multiplier: 1,
        entryPriceCents: 500,
        exitPriceCents: null,
        stopPriceCents: 700,
        targetPriceCents: null,
        feesCents: 25,
        openedAt: '2026-03-02T15:00:00.000Z',
        closedAt: null,
        notes: '',
        screenshotPath: null,
        underlying: null,
        optionType: null,
        strikeCents: null,
        expiration: null,
        createdAt: '2026-03-02T15:00:00.000Z',
        updatedAt: '2026-03-02T15:00:00.000Z',
      },
    ],
    tags: [],
    tradeTags: [],
    rules: [],
    tradeRuleChecks: [],
    preferences: [{ key: 'theme', value: 'light' }],
    ...overrides,
  };
  return parseJournalBackup(serializeJournal(records, '2026-03-15T18:00:00.000Z'));
}

describe('replaceJournal', () => {
  it('replaces trades, tags, and settings, and keeps the schema version', async () => {
    const db = openMemoryDatabase();
    await migrate(db);
    const old = await insertTrade(db, stock());
    const tag = await insertTag(db, 'Bounce');
    await setTradeTags(db, old.id, [tag.id]);
    await setPreference(db, THEME_PREFERENCE_KEY, 'dark');

    await replaceJournal(db, backup());

    const loaded = await loadJournal(db);
    expect(loaded.trades.map((trade) => trade.symbol)).toEqual(['TEST']);
    expect(loaded.trades[0]).toMatchObject({ quantityMilli: 1500, feesCents: 25, status: 'open' });
    expect(loaded.tags).toEqual([]);
    expect(loaded.tradeTags).toEqual([]);
    expect(loaded.preferences).toEqual([{ key: 'theme', value: 'light' }]);
    expect(await db.getFirstAsync('SELECT MAX(version) AS version FROM schema_migrations')).toEqual({
      version: 3,
    });
  });

  it('keeps the device app lock when a backup names a different one', async () => {
    const db = openMemoryDatabase();
    await migrate(db);
    await setPreference(db, APP_LOCK_PREFERENCE_KEY, 'on');
    const next = backup();
    next.preferences = [
      { key: 'theme', value: 'light' },
      { key: 'appLock', value: 'off' },
    ];

    await replaceJournal(db, next);

    expect(await getPreference(db, APP_LOCK_PREFERENCE_KEY)).toBe('on');
    expect(await getPreference(db, THEME_PREFERENCE_KEY)).toBe('light');
  });

  it('leaves the current journal in place when the backup is rejected', async () => {
    const db = openMemoryDatabase();
    await migrate(db);
    await insertTrade(db, stock());
    const next = backup();
    next.tradeTags = [{ tradeId: next.trades[0]!.id, tagId: 'missing' }];

    await expect(replaceJournal(db, next)).rejects.toThrow(/trade tag/i);
    expect(await loadJournal(db)).toMatchObject({
      trades: [expect.objectContaining({ symbol: 'DEMO' })],
    });
  });
});
