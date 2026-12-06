import { BOT_TRADES_SCHEMA, parseBotTrades, planBotImport } from '../botTrades';
import type { JournalRecords } from '../journal';
import { PORTABLE_HEADER, PORTABLE_SCHEMA, serializePortable } from '../portable';
import type { Trade } from '../../db/types';

function trade(overrides: Partial<Trade> = {}): Trade {
  return {
    id: 'example-portable-1',
    symbol: 'DEMO',
    side: 'long',
    instrument: 'stock',
    status: 'closed',
    quantityMilli: 2500,
    multiplier: 1,
    entryPriceCents: 2550,
    exitPriceCents: 2625,
    stopPriceCents: 2400,
    targetPriceCents: 3000,
    feesCents: 130,
    openedAt: '2026-06-01T16:00:00.000Z',
    closedAt: '2026-06-03T16:00:00.000Z',
    notes: 'Fake example. Not a real trade.',
    screenshotPath: 'file:///screenshots/demo.jpg',
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
    createdAt: '2026-06-01T16:00:00.000Z',
    updatedAt: '2026-06-03T16:00:00.000Z',
    ...overrides,
  };
}

function records(overrides: Partial<JournalRecords> = {}): JournalRecords {
  return {
    trades: [trade()],
    tags: [
      {
        id: 'tag-b',
        name: 'Paper',
        color: '#D6A15E',
        archived: true,
        createdAt: '2026-06-01T12:00:00.000Z',
      },
      {
        id: 'tag-a',
        name: 'Sample setup',
        color: '#6B8F71',
        archived: false,
        createdAt: '2026-05-01T12:00:00.000Z',
      },
    ],
    tradeTags: [
      { tradeId: 'example-portable-1', tagId: 'tag-b' },
      { tradeId: 'example-portable-1', tagId: 'tag-a' },
    ],
    rules: [
      {
        id: 'rule-b',
        name: 'Fits a setup',
        description: 'The setup is one the person wrote down.',
        active: false,
        position: 1,
        createdAt: '2026-06-02T12:00:00.000Z',
        updatedAt: '2026-06-02T12:00:00.000Z',
      },
      {
        id: 'rule-a',
        name: 'Stop set before entry',
        description: '',
        active: true,
        position: 0,
        createdAt: '2026-06-01T12:00:00.000Z',
        updatedAt: '2026-06-01T12:00:00.000Z',
      },
    ],
    tradeRuleChecks: [{ tradeId: 'example-portable-1', ruleId: 'rule-a', followed: true }],
    preferences: [
      { key: 'theme', value: 'dark' },
      { key: 'appLock', value: 'on' },
    ],
    ...overrides,
  };
}

function bodyOf(text: string): {
  schema: string;
  trades: Record<string, unknown>[];
  tags: Record<string, unknown>[];
  rules: Record<string, unknown>[];
} {
  return JSON.parse(text.slice(text.indexOf('{'))) as ReturnType<typeof bodyOf>;
}

describe('mytradez.portable.v1', () => {
  it('writes a header and the trades, tags, and rules without the app lock setting', () => {
    const text = serializePortable(records());
    expect(text.startsWith(`${PORTABLE_HEADER}\n\n{`)).toBe(true);
    expect(text).not.toContain('appLock');
    expect(text).not.toContain('theme');
    expect(text).not.toContain('screenshot');

    const body = bodyOf(text);
    expect(Object.keys(body).sort()).toEqual(['rules', 'schema', 'tags', 'trades']);
    expect(body.schema).toBe(PORTABLE_SCHEMA);
    expect(body.trades[0]).toEqual({
      id: 'example-portable-1',
      ticker: 'DEMO',
      side: 'long',
      qty: 2.5,
      entryPrice: 25.5,
      entryDate: '2026-06-01T16:00:00.000Z',
      exitPrice: 26.25,
      exitDate: '2026-06-03T16:00:00.000Z',
      tags: ['Paper', 'Sample setup'],
      notes: 'Fake example. Not a real trade.',
    });
    expect(body.tags).toEqual([
      { name: 'Paper', color: '#D6A15E', archived: true },
      { name: 'Sample setup', color: '#6B8F71', archived: false },
    ]);
    expect(body.rules).toEqual([
      { name: 'Stop set before entry', description: '', active: true },
      { name: 'Fits a setup', description: 'The setup is one the person wrote down.', active: false },
    ]);
  });

  it('exports trades the bot format accepts, and their journal ids are duplicates on import', () => {
    const original = records({
      trades: [
        trade({ id: 'example-open', status: 'open', exitPriceCents: null, closedAt: null, notes: '', quantityMilli: 1, entryPriceCents: 1 }),
        trade({
          id: 'example-option',
          symbol: 'TEST',
          instrument: 'option',
          multiplier: 100,
          quantityMilli: 3000,
          entryPriceCents: 33,
          exitPriceCents: 0,
          underlying: 'DEMO',
          optionType: 'call',
          strikeCents: 5000,
          expiration: '2026-07-17',
        }),
      ],
      tradeTags: [],
    });
    const text = serializePortable(original);
    const body = bodyOf(text);
    expect(body.trades[0]).toEqual({
      id: 'example-open',
      ticker: 'DEMO',
      side: 'long',
      qty: 0.001,
      entryPrice: 0.01,
      entryDate: '2026-06-01T16:00:00.000Z',
    });
    expect(body.trades[1]).not.toHaveProperty('underlying');
    expect(body.trades[1]).not.toHaveProperty('fees');
    expect(body.trades[1]).toMatchObject({ ticker: 'TEST', qty: 3, entryPrice: 0.33, exitPrice: 0 });

    const parsed = parseBotTrades(JSON.stringify({ schema: BOT_TRADES_SCHEMA, trades: body.trades }));
    expect(parsed.rejected).toEqual([]);
    expect(parsed.trades.map((row) => row.trade)).toMatchObject([
      { id: 'example-open', quantity: 0.001, entryPriceCents: 1, exitPriceCents: null },
      { id: 'example-option', quantity: 3, entryPriceCents: 33, exitPriceCents: 0 },
    ]);
    const plan = planBotImport(parsed, new Set(original.trades.map((item) => item.id)));
    expect(plan.add).toEqual([]);
    expect(plan.skipped.map((row) => row.id)).toEqual(['example-open', 'example-option']);
  });
});
