import { parseBotTrades, planBotImport, BOT_TRADES_SCHEMA } from '../../backup/botTrades';
import { serializePortable } from '../../backup/portable';
import { loadJournal } from '../backup';
import { mergeBotTrades } from '../botImport';
import { migrate } from '../migrate';
import { APP_LOCK_PREFERENCE_KEY, getPreference, setPreference, THEME_PREFERENCE_KEY } from '../preferences';
import { insertRule, listRules } from '../rules';
import { archiveTag, insertTag, listTags, listTradeTagIds, setTradeTags } from '../tags';
import { insertTrade, listTrades } from '../trades';
import type { NewTrade } from '../types';
import { DEFAULT_TAG_COLOR } from '../validate';
import { openMemoryDatabase } from './memory';

const NOW = new Date('2026-06-15T12:00:00.000Z');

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
    openedAt: '2026-05-01T15:00:00.000Z',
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

function tradeList(trades: unknown[]): string {
  return JSON.stringify({ schema: BOT_TRADES_SCHEMA, trades });
}

describe('mergeBotTrades', () => {
  it('appends validated trades, skips an id already stored, and reports nothing until merge runs', async () => {
    const db = openMemoryDatabase();
    await migrate(db);
    const existing = await insertTrade(db, stock());
    await insertTag(db, 'Sample setup');
    await insertRule(db, { name: 'Stop set', description: '', active: true });
    await setPreference(db, THEME_PREFERENCE_KEY, 'dark');
    await setPreference(db, APP_LOCK_PREFERENCE_KEY, 'on');

    const parsed = parseBotTrades(
      tradeList([
        {
          id: existing.id,
          ticker: 'TEST',
          side: 'short',
          qty: 9,
          entryPrice: 4,
          entryDate: '2026-06-01',
        },
        {
          id: 'example-demo-long',
          ticker: 'demo',
          side: 'long',
          qty: 2.5,
          entryPrice: '25.50',
          entryDate: '2026-06-01',
          exitPrice: 26.25,
          exitDate: '2026-06-03',
          tags: ['sample setup', 'Paper'],
          notes: ' Fake example. ',
          fees: 50,
        },
        { ticker: 'nope!', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
      ]),
    );
    const plan = planBotImport(parsed, new Set([existing.id]));
    expect(plan.add.map((trade) => trade.id)).toEqual(['example-demo-long']);
    expect(plan.skipped).toEqual([{ index: 1, id: existing.id }]);
    expect(plan.rejected).toEqual([
      { index: 3, reason: 'Use 1 to 10 letters, numbers, dots, dashes, or slashes.' },
    ]);
    expect(await listTrades(db)).toHaveLength(1);

    const result = await mergeBotTrades(db, plan.add, NOW);

    expect(result).toEqual({ added: 1, skipped: 0 });
    const trades = await listTrades(db);
    expect(trades.map((trade) => trade.symbol).sort()).toEqual(['DEMO', 'DEMO']);
    const added = trades.find((trade) => trade.id === 'example-demo-long');
    expect(added).toMatchObject({
      symbol: 'DEMO',
      side: 'long',
      instrument: 'stock',
      status: 'closed',
      quantityMilli: 2500,
      multiplier: 1,
      entryPriceCents: 2550,
      exitPriceCents: 2625,
      feesCents: 0,
      stopPriceCents: null,
      notes: 'Fake example.',
      createdAt: NOW.toISOString(),
    });
    const tags = await listTags(db);
    expect(tags.map((tag) => tag.name).sort()).toEqual(['Paper', 'Sample setup']);
    expect(tags.find((tag) => tag.name === 'Paper')).toMatchObject({
      color: DEFAULT_TAG_COLOR,
      archived: false,
    });
    const links = await listTradeTagIds(db);
    const sample = tags.find((tag) => tag.name === 'Sample setup');
    expect(links.filter((link) => link.tradeId === 'example-demo-long')).toHaveLength(2);
    expect(links).toContainEqual({ tradeId: 'example-demo-long', tagId: sample?.id });
    expect(await listRules(db)).toMatchObject([{ name: 'Stop set' }]);
    expect(await getPreference(db, THEME_PREFERENCE_KEY)).toBe('dark');
    expect(await getPreference(db, APP_LOCK_PREFERENCE_KEY)).toBe('on');

    const again = await mergeBotTrades(db, plan.add, NOW);
    expect(again).toEqual({ added: 0, skipped: 1 });
    expect(await listTrades(db)).toHaveLength(2);
  });

  it('exports a portable file and merge-imports it with no duplicate trades', async () => {
    const source = openMemoryDatabase();
    await migrate(source);
    const saved = await insertTrade(
      source,
      stock({
        quantity: 2.5,
        entryPriceCents: 2550,
        exitPriceCents: 2625,
        status: 'closed',
        openedAt: '2026-06-01T16:00:00.000Z',
        closedAt: '2026-06-03T16:00:00.000Z',
        notes: 'Fake example. Not a real trade.',
      }),
    );
    const tag = await insertTag(source, 'Sample setup');
    await insertTag(source, 'Unused');
    await setTradeTags(source, saved.id, [tag.id]);
    await insertRule(source, { name: 'Stop set before entry', description: '', active: true });
    await setPreference(source, APP_LOCK_PREFERENCE_KEY, 'on');

    const parsed = parseBotTrades(serializePortable(await loadJournal(source)));
    expect(parsed.rejected).toEqual([]);
    expect(parsed.duplicates).toEqual([]);
    const plan = planBotImport(parsed, new Set());
    expect(plan.skipped).toEqual([]);

    const target = openMemoryDatabase();
    await migrate(target);
    expect(await mergeBotTrades(target, plan.add, NOW)).toEqual({ added: 1, skipped: 0 });
    expect(await listTrades(target)).toMatchObject([
      {
        id: saved.id,
        symbol: 'DEMO',
        quantityMilli: 2500,
        entryPriceCents: 2550,
        exitPriceCents: 2625,
        notes: 'Fake example. Not a real trade.',
      },
    ]);
    expect((await listTags(target)).map((item) => item.name)).toEqual(['Sample setup']);
    expect(await listTradeTagIds(target)).toEqual([{ tradeId: saved.id, tagId: expect.any(String) }]);
    expect(await listRules(target)).toEqual([]);
    expect(await getPreference(target, APP_LOCK_PREFERENCE_KEY)).toBeNull();

    expect(await mergeBotTrades(target, plan.add, NOW)).toEqual({ added: 0, skipped: 1 });
    expect(await listTrades(target)).toHaveLength(1);
    expect(await listTradeTagIds(target)).toHaveLength(1);
  });

  it('reuses an archived tag and leaves it archived', async () => {
    const db = openMemoryDatabase();
    await migrate(db);
    const tag = await insertTag(db, 'Paper');
    await archiveTag(db, tag.id);
    const parsed = parseBotTrades(
      tradeList([
        {
          id: 'example-paper',
          ticker: 'TEST',
          side: 'long',
          qty: 1,
          entryPrice: 3,
          entryDate: '2026-06-01',
          tags: ['paper'],
        },
      ]),
    );
    const trade = parsed.trades[0]?.trade;
    if (!trade) {
      throw new Error('expected a trade');
    }

    await mergeBotTrades(db, [trade], NOW);

    expect(await listTags(db)).toEqual([expect.objectContaining({ id: tag.id, name: 'Paper', archived: true })]);
    expect(await listTradeTagIds(db)).toEqual([{ tradeId: 'example-paper', tagId: tag.id }]);
  });

  it('skips a second copy of the same id inside one merge', async () => {
    const db = openMemoryDatabase();
    await migrate(db);
    const parsed = parseBotTrades(
      tradeList([{ ticker: 'TEST', side: 'long', qty: 1, entryPrice: 3, entryDate: '2026-06-04T15:30:00Z' }]),
    );
    const trade = parsed.trades[0]?.trade;
    if (!trade) {
      throw new Error('expected a trade');
    }
    const result = await mergeBotTrades(db, [trade, trade], NOW);
    expect(result).toEqual({ added: 1, skipped: 1 });
    expect(await listTrades(db)).toHaveLength(1);
  });
});
