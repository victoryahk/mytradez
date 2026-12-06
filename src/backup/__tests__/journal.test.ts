import { parseJournalBackup, serializeJournal, tradesToCsv, type JournalRecords } from '../journal';
import type { Trade } from '../../db/types';

const EXPORTED_AT = '2026-03-15T18:00:00.000Z';

function records(overrides: Partial<JournalRecords> = {}): JournalRecords {
  const trade: Trade = {
    id: 'trade-1',
    symbol: 'DEMO',
    side: 'long',
    instrument: 'option',
    status: 'closed',
    quantityMilli: 2500,
    multiplier: 100,
    entryPriceCents: 150,
    exitPriceCents: 200,
    stopPriceCents: 100,
    targetPriceCents: 250,
    feesCents: 130,
    openedAt: '2026-03-01T15:00:00.000Z',
    closedAt: '2026-03-01T16:00:00.000Z',
    notes: 'Said "hold", then flat',
    screenshotPath: 'file:///screenshots/demo.jpg',
    underlying: 'TEST',
    optionType: 'call',
    strikeCents: 5000,
    expiration: '2026-04-17',
    createdAt: '2026-03-01T15:00:00.000Z',
    updatedAt: '2026-03-01T16:00:00.000Z',
  };
  return {
    trades: [trade],
    tags: [
      {
        id: 'tag-1',
        name: 'Bounce',
        color: '#6B8F71',
        archived: false,
        createdAt: '2026-03-01T12:00:00.000Z',
      },
    ],
    tradeTags: [{ tradeId: 'trade-1', tagId: 'tag-1' }],
    rules: [
      {
        id: 'rule-1',
        name: 'Stop set',
        description: '',
        active: true,
        position: 0,
        createdAt: '2026-03-01T12:00:00.000Z',
        updatedAt: '2026-03-01T12:00:00.000Z',
      },
    ],
    tradeRuleChecks: [{ tradeId: 'trade-1', ruleId: 'rule-1', followed: true }],
    preferences: [{ key: 'theme', value: 'dark' }],
    ...overrides,
  };
}

describe('journal backup', () => {
  it('round-trips cents, milli-quantity, tags, rules, and the theme', () => {
    const original = records();
    const parsed = parseJournalBackup(serializeJournal(original, EXPORTED_AT));
    expect(parsed).toEqual({ schemaVersion: 1, exportedAt: EXPORTED_AT, ...original });
    expect(parsed.trades[0]?.quantityMilli).toBe(2500);
    expect(parsed.trades[0]?.feesCents).toBe(130);
  });

  it('rejects a file that is not this backup', () => {
    expect(() => parseJournalBackup('not json')).toThrow(/valid JSON/);
    expect(() => parseJournalBackup('[]')).toThrow(/could not be read/);
    expect(() =>
      parseJournalBackup(JSON.stringify({ ...records(), schemaVersion: 2, exportedAt: EXPORTED_AT })),
    ).toThrow(/different version/);
    expect(() =>
      parseJournalBackup(JSON.stringify({ schema: 'mytradez.trades.v1', trades: [] })),
    ).toThrow(/Import trades/);
  });

  it('rejects a closed trade without an exit, a dangling tag, and a bad quantity', () => {
    const closed = records();
    closed.trades[0] = { ...closed.trades[0]!, exitPriceCents: null, closedAt: null, status: 'closed' };
    expect(() => parseJournalBackup(JSON.stringify({ schemaVersion: 1, exportedAt: EXPORTED_AT, ...closed }))).toThrow(
      /exit price/i,
    );

    const dangling = records();
    dangling.tradeTags = [{ tradeId: 'trade-1', tagId: 'missing' }];
    expect(() => parseJournalBackup(JSON.stringify({ schemaVersion: 1, exportedAt: EXPORTED_AT, ...dangling }))).toThrow(
      /trade tag/i,
    );

    const fractional = records();
    fractional.trades[0] = { ...fractional.trades[0]!, quantityMilli: 1.5 };
    expect(() =>
      parseJournalBackup(JSON.stringify({ schemaVersion: 1, exportedAt: EXPORTED_AT, ...fractional })),
    ).toThrow(/milli-units/);
  });

  it('exports a stored 16-character ticker and imports that legacy symbol', () => {
    const legacy = records();
    legacy.trades[0] = {
      ...legacy.trades[0]!,
      symbol: 'ABCDEFGHIJKLMNOP',
      underlying: 'QRSTUVWXYZ123456',
    };
    const text = serializeJournal(legacy, EXPORTED_AT);
    expect(JSON.parse(text).trades[0].symbol).toBe('ABCDEFGHIJKLMNOP');
    const parsed = parseJournalBackup(text);
    expect(parsed.trades[0]).toMatchObject({
      symbol: 'ABCDEFGHIJKLMNOP',
      underlying: 'QRSTUVWXYZ123456',
    });

    const slash = records();
    slash.trades[0] = { ...slash.trades[0]!, symbol: 'BTC/USD' };
    expect(parseJournalBackup(serializeJournal(slash, EXPORTED_AT)).trades[0]?.symbol).toBe('BTC/USD');

    const tooLong = records();
    tooLong.trades[0] = { ...tooLong.trades[0]!, symbol: 'ABCDEFGHIJKLMNOPQ' };
    expect(() =>
      parseJournalBackup(JSON.stringify({ schemaVersion: 1, exportedAt: EXPORTED_AT, ...tooLong })),
    ).toThrow(/16/);
  });

  it('leaves the app lock setting out of the file and ignores one that is present', () => {
    const withLock = records();
    withLock.preferences = [
      { key: 'theme', value: 'dark' },
      { key: 'appLock', value: 'on' },
    ];
    const text = serializeJournal(withLock, EXPORTED_AT);
    expect(JSON.parse(text).preferences).toEqual([{ key: 'theme', value: 'dark' }]);

    const file = records();
    const parsed = parseJournalBackup(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: EXPORTED_AT,
        ...file,
        preferences: [
          { key: 'theme', value: 'light' },
          { key: 'appLock', value: 'off' },
        ],
      }),
    );
    expect(parsed.preferences).toEqual([{ key: 'theme', value: 'light' }]);
  });

  it('rejects a theme that is not dark or light', () => {
    const bad = records();
    bad.preferences = [{ key: 'theme', value: 'sepia' }];
    expect(() => parseJournalBackup(JSON.stringify({ schemaVersion: 1, exportedAt: EXPORTED_AT, ...bad }))).toThrow(
      /dark or light/,
    );
  });
});

describe('tradesToCsv', () => {
  it('writes dollars and quotes a note that contains a comma', () => {
    const trade = records().trades[0]!;
    const csv = tradesToCsv([trade], new Map([[trade.id, ['Bounce']]]));
    expect(csv).toBe(
      [
        'symbol,side,instrument,status,quantity,entry,exit,stop,target,fees,opened,closed,pnl,tags,notes',
        'DEMO,long,option,closed,2.5,1.50,2.00,1.00,2.50,1.30,2026-03-01T15:00:00.000Z,2026-03-01T16:00:00.000Z,123.70,Bounce,"Said ""hold"", then flat"',
        '',
      ].join('\n'),
    );
  });

  it('prefixes a formula-like text cell and leaves negative P&L as a number', () => {
    const trade: Trade = {
      ...records().trades[0]!,
      symbol: '=DEMO',
      instrument: 'stock',
      quantityMilli: 1000,
      multiplier: 1,
      entryPriceCents: 1000,
      exitPriceCents: 500,
      stopPriceCents: null,
      targetPriceCents: null,
      feesCents: 0,
      notes: '=1+1',
      underlying: null,
      optionType: null,
      strikeCents: null,
      expiration: null,
    };
    const row = tradesToCsv([trade], new Map()).split('\n')[1] ?? '';
    expect(row.startsWith("'=DEMO,")).toBe(true);
    expect(row).toContain(',-5.00,');
    expect(row.endsWith(",'=1+1")).toBe(true);

    for (const prefix of ['+', '-', '@', '\t', '\r']) {
      const noted = tradesToCsv([{ ...trade, symbol: 'DEMO', notes: `${prefix}cmd` }], new Map());
      expect(noted).toContain(`'${prefix}cmd`);
    }
  });

  it('leaves exit, close, and P&L blank for an open trade', () => {
    const open: Trade = {
      ...records().trades[0]!,
      id: 'open-1',
      instrument: 'stock',
      status: 'open',
      quantityMilli: 1000,
      multiplier: 1,
      exitPriceCents: null,
      closedAt: null,
      stopPriceCents: null,
      targetPriceCents: null,
      feesCents: 0,
      notes: '',
      screenshotPath: null,
      underlying: null,
      optionType: null,
      strikeCents: null,
      expiration: null,
    };
    const csv = tradesToCsv([open], new Map());
    expect(csv.split('\n')[1]).toBe(
      'DEMO,long,stock,open,1,1.50,,,,0.00,2026-03-01T15:00:00.000Z,,,,',
    );
  });
});
