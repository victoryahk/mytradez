import { aggregateStats, type JournalTrade } from '../aggregate';
import { calendarDay } from '../calendar';
import { selectStatsTrades, statsRangeBounds, type StatsCandidate } from '../range';

type Row = StatsCandidate & { id: string };

function row(overrides: Partial<Row> = {}): Row {
  return {
    id: 'trade',
    closedOn: '2026-03-02',
    openedOn: '2026-03-01',
    tagIds: [],
    ...overrides,
  };
}

function closed(pnlCents: number, overrides: Partial<JournalTrade & StatsCandidate> = {}): JournalTrade & StatsCandidate {
  return {
    side: 'long',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 10000,
    exitPriceCents: 10000 + pnlCents,
    feesCents: 0,
    stopPriceCents: null,
    openedAt: '2026-03-01T15:00:00.000Z',
    closedAt: '2026-03-02T15:00:00.000Z',
    closedOn: '2026-03-02',
    openedOn: '2026-03-01',
    tagIds: [],
    ...overrides,
  };
}

describe('statsRangeBounds', () => {
  it('has no window for all time', () => {
    expect(statsRangeBounds('all', '2026-03-15')).toBeNull();
  });

  it('uses the calendar month, including a leap February', () => {
    expect(statsRangeBounds('month', '2026-03-15')).toEqual({ start: '2026-03-01', end: '2026-03-31' });
    expect(statsRangeBounds('month', '2024-02-10')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(statsRangeBounds('month', '2026-02-10')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });

  it('covers the 30 calendar days ending today, across month and year boundaries', () => {
    expect(statsRangeBounds('last30', '2026-03-01')).toEqual({ start: '2026-01-31', end: '2026-03-01' });
    expect(statsRangeBounds('last30', '2024-03-01')).toEqual({ start: '2024-02-01', end: '2024-03-01' });
    expect(statsRangeBounds('last30', '2026-01-15')).toEqual({ start: '2025-12-17', end: '2026-01-15' });
  });

  it('uses the calendar year', () => {
    expect(statsRangeBounds('year', '2026-07-04')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
  });

  it('rejects a day that is not a real calendar date', () => {
    expect(() => statsRangeBounds('month', '03/15/2026')).toThrow(/YYYY-MM-DD/);
    expect(() => statsRangeBounds('year', '2026-02-29')).toThrow(/real date/);
    expect(() => statsRangeBounds('all', '2026-13-01')).toThrow(/real date/);
  });
});

describe('selectStatsTrades', () => {
  const today = '2026-03-15';

  it('keeps every trade when the range is all and no tag is selected', () => {
    const trades = [row({ id: 'a', closedOn: '2020-01-01' }), row({ id: 'b', closedOn: null, openedOn: null })];
    expect(selectStatsTrades(trades, { range: 'all', tagId: null, today }).map((trade) => trade.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('keeps a closed trade by its close day and an open trade by its open day', () => {
    const trades = [
      row({ id: 'closed-in', closedOn: '2026-03-01', openedOn: '2026-02-01' }),
      row({ id: 'closed-out', closedOn: '2026-02-28', openedOn: '2026-03-01' }),
      row({ id: 'open-in', closedOn: null, openedOn: '2026-03-10' }),
      row({ id: 'open-out', closedOn: null, openedOn: '2026-02-10' }),
      row({ id: 'undated', closedOn: null, openedOn: null }),
    ];
    expect(selectStatsTrades(trades, { range: 'month', tagId: null, today }).map((trade) => trade.id)).toEqual([
      'closed-in',
      'open-in',
    ]);
  });

  it('keeps a trade that includes the selected tag', () => {
    const trades = [
      row({ id: 'both', tagIds: ['bounce', 'open'] }),
      row({ id: 'other', tagIds: ['breakout'] }),
      row({ id: 'none', tagIds: [] }),
    ];
    expect(selectStatsTrades(trades, { range: 'all', tagId: 'bounce', today }).map((trade) => trade.id)).toEqual([
      'both',
    ]);
  });

  it('drops a trade whose day is outside the last 30 days, including a future close', () => {
    const trades = [
      row({ id: 'start', closedOn: '2026-01-31' }),
      row({ id: 'before', closedOn: '2026-01-30' }),
      row({ id: 'today', closedOn: '2026-03-01' }),
      row({ id: 'future', closedOn: '2026-03-02' }),
    ];
    expect(
      selectStatsTrades(trades, { range: 'last30', tagId: null, today: '2026-03-01' }).map((trade) => trade.id),
    ).toEqual(['start', 'today']);
  });

  it('uses the local close day, so a UTC timestamp can fall in the previous month', () => {
    const closedOn = calendarDay('2026-03-01T07:30:00.000Z', 'America/Los_Angeles');
    expect(closedOn).toBe('2026-02-28');
    const trades = [row({ id: 'late', closedOn, openedOn: '2026-02-28' })];
    expect(selectStatsTrades(trades, { range: 'month', tagId: null, today: '2026-03-15' })).toEqual([]);
    expect(selectStatsTrades(trades, { range: 'month', tagId: null, today: '2026-02-15' })).toEqual(trades);
  });

  it('counts filtered open trades apart from closed P&L, in integer cents', () => {
    const closedTrade = closed(0, {
      quantity: 1.5,
      entryPriceCents: 100,
      exitPriceCents: 200,
      feesCents: 1,
      stopPriceCents: 50,
      tagIds: ['bounce'],
    });
    const openTrade: JournalTrade & StatsCandidate = {
      ...closedTrade,
      exitPriceCents: null,
      closedAt: null,
      closedOn: null,
      openedOn: '2026-03-04',
      stopPriceCents: null,
    };
    const outside = closed(500, { closedOn: '2026-01-02', tagIds: ['bounce'] });
    const otherTag = closed(80, { tagIds: ['other'] });

    const stats = aggregateStats(
      selectStatsTrades([closedTrade, openTrade, outside, otherTag], {
        range: 'month',
        tagId: 'bounce',
        today: '2026-03-15',
      }),
    );

    expect(stats.closedCount).toBe(1);
    expect(stats.openCount).toBe(1);
    expect(stats.totalPnlCents).toBe(149);
    expect(Number.isSafeInteger(stats.totalPnlCents)).toBe(true);
    expect(stats.avgR).toBeCloseTo(149 / 75, 10);
    expect(stats.winRate).toBe(1);
  });
});
