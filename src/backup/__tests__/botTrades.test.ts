import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { calendarDayFromTimestamp } from '../../trades/form';
import {
  BOT_TRADES_SCHEMA,
  describeBotImport,
  describeBotImportResult,
  parseBotTrades,
  planBotImport,
} from '../botTrades';
import { PORTABLE_HEADER } from '../portable';

function file(trades: unknown[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ schema: BOT_TRADES_SCHEMA, trades, ...extra });
}

function documentedExample(): string {
  const doc = readFileSync(join(process.cwd(), 'docs/bot-format.md'), 'utf8');
  const blocks = [...doc.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)].map((match) => match[1] ?? '');
  const example = blocks.find((block) => block.includes('example-demo-long'));
  if (!example) {
    throw new Error('docs/bot-format.md is missing the trade example');
  }
  return example;
}

describe('mytradez.trades.v1', () => {
  it('parses the documented example in plain units', () => {
    const parsed = parseBotTrades(documentedExample());
    expect(parsed.rejected).toEqual([]);
    expect(parsed.duplicates).toEqual([]);
    expect(parsed.trades).toHaveLength(2);

    const closed = parsed.trades[0]?.trade;
    expect(closed).toMatchObject({
      id: 'example-demo-long',
      symbol: 'DEMO',
      side: 'long',
      quantity: 10,
      entryPriceCents: 2550,
      exitPriceCents: 2625,
      notes: 'Fake example. Not a real trade.',
      tags: ['Sample setup'],
    });
    expect(calendarDayFromTimestamp(closed?.openedAt ?? '')).toBe('2026-06-01');
    expect(calendarDayFromTimestamp(closed?.closedAt ?? '')).toBe('2026-06-03');

    const open = parsed.trades[1]?.trade;
    expect(open).toMatchObject({
      symbol: 'TEST',
      side: 'short',
      quantity: 2.5,
      entryPriceCents: 10000,
      exitPriceCents: null,
      closedAt: null,
      openedAt: '2026-06-04T15:30:00.000Z',
      tags: ['Sample setup'],
      notes: 'Open example. No exit yet.',
    });
    expect(open?.id).toBe('bot-e52b050b7f82a2ad942defc28cc20912');
  });

  it('keeps a stable id when the ticker case, price text, or tag order changes', () => {
    const first = parseBotTrades(
      file([
        {
          ticker: 'demo',
          side: 'long',
          qty: 1,
          entryPrice: 10,
          entryDate: '2026-06-01',
          tags: ['Beta', 'Alpha'],
          notes: '  same  ',
        },
      ]),
    );
    const second = parseBotTrades(
      file([
        {
          ticker: ' DEMO ',
          side: 'LONG',
          qty: '1.000',
          entryPrice: '10.00',
          entryDate: '2026-06-01',
          tags: ['alpha', 'beta'],
          notes: 'same',
          fees: 99,
        },
      ]),
    );
    expect(first.rejected).toEqual([]);
    expect(second.rejected).toEqual([]);
    expect(first.trades[0]?.trade.id).toBe(second.trades[0]?.trade.id);
    expect(first.trades[0]?.trade.notes).toBe('same');
    expect(first.trades[0]?.trade.entryPriceCents).toBe(1000);
  });

  it('treats the same timestamp in another offset as the same trade', () => {
    const zulu = parseBotTrades(
      file([{ ticker: 'TEST', side: 'short', qty: 1, entryPrice: 5, entryDate: '2026-06-04T15:30:00Z' }]),
    );
    const offset = parseBotTrades(
      file([
        { ticker: 'TEST', side: 'short', qty: 1, entryPrice: 5, entryDate: '2026-06-04T16:30:00+01:00' },
      ]),
    );
    expect(zulu.trades[0]?.trade.id).toBe(offset.trades[0]?.trade.id);
    expect(zulu.trades[0]?.trade.openedAt).toBe('2026-06-04T15:30:00.000Z');
  });

  it('closes at the entry time when the exit price has no exit date', () => {
    const parsed = parseBotTrades(
      file([{ ticker: 'DEMO', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01', exitPrice: 0 }]),
    );
    const trade = parsed.trades[0]?.trade;
    expect(trade?.exitPriceCents).toBe(0);
    expect(trade?.closedAt).toBe(trade?.openedAt);
    expect(parsed.rejected).toEqual([]);
  });

  it('rejects bad rows and keeps the valid ones', () => {
    const parsed = parseBotTrades(
      file([
        { ticker: 'DEMO', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
        { ticker: 'nope!', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
        { ticker: 'TEST', side: 'buy', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
        { ticker: 'TEST', side: 'long', qty: 1, entryPrice: 10.555, entryDate: '2026-06-01' },
        {
          ticker: 'TEST',
          side: 'long',
          qty: 1,
          entryPrice: 10,
          entryDate: '2026-06-02',
          exitPrice: 9,
          exitDate: '2026-06-01',
        },
        4,
        { ticker: 'TEST', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01', exitDate: '2026-06-02' },
        { id: ' spaced', ticker: 'TEST', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
      ]),
    );
    expect(parsed.trades.map((row) => row.trade.symbol)).toEqual(['DEMO']);
    expect(parsed.rejected).toEqual([
      { index: 2, reason: 'Use 1 to 10 letters, numbers, dots, dashes, or slashes.' },
      { index: 3, reason: 'Choose long or short' },
      { index: 4, reason: 'Entry price must be a dollar amount with at most 2 decimal places' },
      { index: 5, reason: 'Close time cannot be before open time' },
      { index: 6, reason: 'This row could not be read' },
      { index: 7, reason: 'Add an exit price, or omit the exit date to leave the trade open.' },
      { index: 8, reason: 'Id must be 1 to 80 characters with no surrounding space' },
    ]);
  });

  it('skips a repeated id inside the file', () => {
    const parsed = parseBotTrades(
      file([
        { id: 'example-1', ticker: 'DEMO', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
        { id: 'example-1', ticker: 'TEST', side: 'short', qty: 2, entryPrice: 4, entryDate: '2026-06-02' },
      ]),
    );
    expect(parsed.trades).toHaveLength(1);
    expect(parsed.trades[0]?.trade.symbol).toBe('DEMO');
    expect(parsed.duplicates).toEqual([{ index: 2, id: 'example-1' }]);
  });

  it('counts adds, journal duplicates, and rejected rows before anything is written', () => {
    const parsed = parseBotTrades(
      file([
        { id: 'already', ticker: 'DEMO', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
        { id: 'fresh', ticker: 'TEST', side: 'short', qty: 2, entryPrice: 8, entryDate: '2026-06-02', exitPrice: 7 },
        { id: 'fresh', ticker: 'TEST', side: 'long', qty: 1, entryPrice: 8, entryDate: '2026-06-03' },
        { ticker: '', side: 'long', qty: 1, entryPrice: 8, entryDate: '2026-06-03' },
      ]),
    );
    const plan = planBotImport(parsed, new Set(['already']));
    expect(plan.add.map((trade) => trade.id)).toEqual(['fresh']);
    expect(plan.skipped.map((row) => row.index)).toEqual([1, 3]);
    expect(plan.rejected).toEqual([{ index: 4, reason: 'Enter a ticker.' }]);

    const copy = describeBotImport(plan);
    expect(copy.canConfirm).toBe(true);
    expect(copy.title).toBe('Add this trade?');
    expect(copy.confirmLabel).toBe('Add trade');
    expect(copy.body).toBe(
      '1 trade will be added. 2 duplicates will be skipped.\n\n1 row was rejected:\nRow 4: Enter a ticker.',
    );
    expect(describeBotImportResult(1, 2, plan.rejected)).toBe(
      '1 trade added. 2 duplicates skipped.\n\n1 row was rejected:\nRow 4: Enter a ticker.',
    );
  });

  it('does not offer a confirm when every row is a duplicate or rejected', () => {
    const parsed = parseBotTrades(
      file([{ id: 'already', ticker: 'DEMO', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' }]),
    );
    const copy = describeBotImport(planBotImport(parsed, new Set(['already'])));
    expect(copy.canConfirm).toBe(false);
    expect(copy.body).toBe('0 trades will be added. 1 duplicate will be skipped.');
  });

  it('rejects a file that is not this trade list', () => {
    expect(() => parseBotTrades('not json')).toThrow(/valid JSON/);
    expect(() => parseBotTrades('[]')).toThrow(/could not be read/);
    expect(() => parseBotTrades(JSON.stringify({ schema: 'mytradez.trades.v2', trades: [] }))).toThrow(
      /not a mytradez.trades.v1/,
    );
    expect(() => parseBotTrades(JSON.stringify({ schema: BOT_TRADES_SCHEMA, trades: {} }))).toThrow(
      /Trades could not be read/,
    );
    expect(() =>
      parseBotTrades(JSON.stringify({ schemaVersion: 1, trades: [], tags: [], rules: [] })),
    ).toThrow(/full journal backup/);
  });

  it('reads trades from a portable file and ignores the header and rules', () => {
    const text = `${PORTABLE_HEADER}\n\n${JSON.stringify(
      {
        schema: 'mytradez.portable.v1',
        trades: [
          { id: 'example-1', ticker: 'DEMO', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
          { ticker: 'nope!', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' },
        ],
        tags: [{ name: 'Unused' }],
        rules: [{ nope: true }],
      },
      null,
      2,
    )}\n`;
    const parsed = parseBotTrades(text);
    expect(parsed.duplicates).toEqual([]);
    expect(parsed.trades.map((row) => row.trade.id)).toEqual(['example-1']);
    expect(parsed.rejected).toEqual([
      { index: 2, reason: 'Use 1 to 10 letters, numbers, dots, dashes, or slashes.' },
    ]);
  });

  it('accepts a leading byte order mark', () => {
    const parsed = parseBotTrades(
      `\uFEFF${file([{ ticker: 'DEMO', side: 'long', qty: 1, entryPrice: 10, entryDate: '2026-06-01' }])}`,
    );
    expect(parsed.trades).toHaveLength(1);
    expect(parsed.rejected).toEqual([]);
  });
});
