import { aggregateStats, dailyPnl, ruleCompliance, type JournalTrade } from '../aggregate';

function closed(overrides: Partial<JournalTrade> = {}): JournalTrade {
  return {
    side: 'long',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 1000,
    exitPriceCents: 1000,
    feesCents: 0,
    stopPriceCents: null,
    openedAt: '2026-01-01T14:00:00.000Z',
    closedAt: '2026-01-01T15:00:00.000Z',
    closedOn: '2026-01-01',
    ...overrides,
  };
}

/** A closed trade whose P&L is exactly `pnlCents`, with optional R via a stop. */
function withPnl(pnlCents: number, overrides: Partial<JournalTrade> = {}): JournalTrade {
  return closed({
    entryPriceCents: 10000,
    exitPriceCents: 10000 + pnlCents,
    ...overrides,
  });
}

describe('aggregateStats', () => {
  it('returns empty figures for no trades', () => {
    expect(aggregateStats([])).toEqual({
      closedCount: 0,
      openCount: 0,
      winCount: 0,
      lossCount: 0,
      breakEvenCount: 0,
      winRate: null,
      avgWinCents: null,
      avgLossCents: null,
      profitFactor: null,
      expectancyCents: null,
      avgR: null,
      largestWinCents: null,
      largestLossCents: null,
      maxDrawdownCents: 0,
      totalPnlCents: 0,
    });
  });

  it('ignores open trades', () => {
    const stats = aggregateStats([
      withPnl(100, { closedOn: '2026-01-02' }),
      closed({ exitPriceCents: null, closedAt: null, closedOn: null }),
    ]);
    expect(stats.closedCount).toBe(1);
    expect(stats.openCount).toBe(1);
    expect(stats.totalPnlCents).toBe(100);
    expect(stats.winRate).toBe(1);
  });

  it('splits wins, losses, and break-evens', () => {
    const stats = aggregateStats([withPnl(200), withPnl(100), withPnl(-50), withPnl(0)]);
    expect(stats.winCount).toBe(2);
    expect(stats.lossCount).toBe(1);
    expect(stats.breakEvenCount).toBe(1);
    expect(stats.winRate).toBe(0.5);
    expect(stats.avgWinCents).toBe(150);
    expect(stats.avgLossCents).toBe(-50);
    expect(stats.profitFactor).toBe(6);
    expect(stats.expectancyCents).toBe(63);
    expect(stats.totalPnlCents).toBe(250);
    expect(stats.largestWinCents).toBe(200);
    expect(stats.largestLossCents).toBe(-50);
  });

  it('rounds a three-trade average to the nearest cent, away from zero', () => {
    const wins = aggregateStats([withPnl(500), withPnl(190), withPnl(400)]);
    expect(wins.avgWinCents).toBe(363);
    expect(wins.totalPnlCents).toBe(1090);

    const losses = aggregateStats([withPnl(-1), withPnl(-2)]);
    expect(losses.avgLossCents).toBe(-2);
  });

  it('keeps break-even out of the win and loss averages', () => {
    const stats = aggregateStats([withPnl(0)]);
    expect(stats.winRate).toBe(0);
    expect(stats.expectancyCents).toBe(0);
    expect(stats.avgWinCents).toBeNull();
    expect(stats.avgLossCents).toBeNull();
    expect(stats.largestWinCents).toBeNull();
    expect(stats.largestLossCents).toBeNull();
    expect(stats.profitFactor).toBeNull();
    expect(stats.maxDrawdownCents).toBe(0);
  });

  it('returns null profit factor when nothing was lost, and zero when nothing was won', () => {
    expect(aggregateStats([withPnl(40), withPnl(10)]).profitFactor).toBeNull();
    expect(aggregateStats([withPnl(-40)]).profitFactor).toBe(0);
    expect(aggregateStats([withPnl(-40)]).winRate).toBe(0);
    expect(aggregateStats([withPnl(-40)]).avgWinCents).toBeNull();
    expect(aggregateStats([withPnl(40)]).avgLossCents).toBeNull();
  });

  it('averages R only for closed trades that have a stop', () => {
    const stats = aggregateStats([
      withPnl(100, { stopPriceCents: 9900 }),
      withPnl(-50, { stopPriceCents: 9900 }),
      withPnl(25),
      closed({ exitPriceCents: null, closedAt: null, stopPriceCents: 900 }),
    ]);
    expect(stats.avgR).toBeCloseTo((1 + -0.5) / 2, 10);
  });

  it('returns null average R when no closed trade has a usable stop', () => {
    expect(aggregateStats([withPnl(100), withPnl(-50, { stopPriceCents: 10000 })]).avgR).toBeNull();
  });

  it('measures max drawdown on the equity curve, including a loss from zero', () => {
    const rising = aggregateStats([
      withPnl(100, { closedOn: '2026-01-01' }),
      withPnl(50, { closedOn: '2026-01-02' }),
    ]);
    expect(rising.maxDrawdownCents).toBe(0);

    const fromZero = aggregateStats([withPnl(-80, { closedOn: '2026-01-01' })]);
    expect(fromZero.maxDrawdownCents).toBe(80);

    const curve = aggregateStats([
      withPnl(100, { closedOn: '2026-01-01' }),
      withPnl(-40, { closedOn: '2026-01-02' }),
      withPnl(-80, { closedOn: '2026-01-03' }),
      withPnl(200, { closedOn: '2026-01-04' }),
    ]);
    expect(curve.maxDrawdownCents).toBe(120);
  });

  it('sorts the equity curve by close date and keeps same-day input order', () => {
    const sameDay = aggregateStats([
      withPnl(-1, { closedOn: '2026-01-02' }),
      withPnl(10, { closedOn: '2026-01-02' }),
      withPnl(-1, { closedOn: '2026-01-02' }),
    ]);
    expect(sameDay.maxDrawdownCents).toBe(1);

    const reordered = aggregateStats([
      withPnl(-1, { closedOn: '2026-01-02' }),
      withPnl(10, { closedOn: '2026-01-01' }),
      withPnl(-1, { closedOn: '2026-01-02' }),
    ]);
    expect(reordered.maxDrawdownCents).toBe(2);
  });

  it('includes an undated closed trade in totals', () => {
    const stats = aggregateStats([withPnl(100, { closedOn: null }), withPnl(-40)]);
    expect(stats.totalPnlCents).toBe(60);
    expect(stats.closedCount).toBe(2);
  });
});

describe('dailyPnl', () => {
  it('returns no buckets when there are no closed trades', () => {
    expect(dailyPnl([])).toEqual([]);
    expect(dailyPnl([closed({ exitPriceCents: null, closedAt: null })])).toEqual([]);
  });

  it('groups a calendar day and sorts the buckets', () => {
    const buckets = dailyPnl([
      withPnl(-1, { closedOn: '2026-01-02' }),
      withPnl(10, { closedOn: '2026-01-01' }),
      withPnl(-1, { closedOn: '2026-01-02' }),
      withPnl(100, { closedOn: '  ' }),
      closed({ exitPriceCents: null, closedAt: null, closedOn: '2026-01-03' }),
    ]);
    expect(buckets).toEqual([
      { date: '2026-01-01', pnlCents: 10, tradeCount: 1 },
      { date: '2026-01-02', pnlCents: -2, tradeCount: 2 },
    ]);
  });
});

describe('ruleCompliance', () => {
  it('returns a null rate when there are no checks', () => {
    expect(ruleCompliance([])).toEqual({
      compliant: { tradeCount: 0, totalPnlCents: 0 },
      broken: { tradeCount: 0, totalPnlCents: 0 },
      compliantRate: null,
    });
  });

  it('splits compliant and broken trades', () => {
    const split = ruleCompliance([
      { compliant: true, pnlCents: 100 },
      { compliant: true, pnlCents: -20 },
      { compliant: false, pnlCents: -50 },
    ]);
    expect(split.compliant).toEqual({ tradeCount: 2, totalPnlCents: 80 });
    expect(split.broken).toEqual({ tradeCount: 1, totalPnlCents: -50 });
    expect(split.compliantRate).toBeCloseTo(2 / 3, 10);
  });

  it('handles an all-compliant and an all-broken sample', () => {
    expect(ruleCompliance([{ compliant: true, pnlCents: 5 }]).compliantRate).toBe(1);
    expect(ruleCompliance([{ compliant: false, pnlCents: -5 }]).compliantRate).toBe(0);
  });

  it('rejects a non-integer P&L', () => {
    expect(() => ruleCompliance([{ compliant: true, pnlCents: 1.5 }])).toThrow(/integer/);
  });
});
