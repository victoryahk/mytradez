import { equityCurve, type JournalTrade } from '../aggregate';
import { plotEquity, polylinePoints } from '../equity';

function closed(pnlCents: number, closedOn: string | null): JournalTrade {
  return {
    side: 'long',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 10000,
    exitPriceCents: 10000 + pnlCents,
    feesCents: 0,
    stopPriceCents: null,
    openedAt: '2026-01-01T14:00:00.000Z',
    closedAt: '2026-01-01T15:00:00.000Z',
    closedOn,
  };
}

describe('equityCurve', () => {
  it('starts at zero and skips open trades', () => {
    expect(equityCurve([])).toEqual([{ tradeCount: 0, equityCents: 0 }]);
    expect(
      equityCurve([
        {
          side: 'long',
          quantity: 1,
          multiplier: 1,
          entryPriceCents: 1000,
          exitPriceCents: null,
          feesCents: 0,
          stopPriceCents: null,
          openedAt: '2026-01-01T14:00:00.000Z',
          closedAt: null,
        },
      ]),
    ).toEqual([{ tradeCount: 0, equityCents: 0 }]);
  });

  it('accumulates closed P&L in close-day order, keeping same-day input order', () => {
    const curve = equityCurve([
      closed(-40, '2026-01-02'),
      closed(100, '2026-01-01'),
      closed(-80, '2026-01-03'),
      closed(200, '2026-01-04'),
    ]);
    expect(curve).toEqual([
      { tradeCount: 0, equityCents: 0 },
      { tradeCount: 1, equityCents: 100 },
      { tradeCount: 2, equityCents: 60 },
      { tradeCount: 3, equityCents: -20 },
      { tradeCount: 4, equityCents: 180 },
    ]);
  });

  it('keeps two trades on the same day in input order', () => {
    const curve = equityCurve([closed(-1, '2026-01-02'), closed(10, '2026-01-02'), closed(-1, '2026-01-02')]);
    expect(curve.map((point) => point.equityCents)).toEqual([0, -1, 9, 8]);
  });

  it('puts an undated close after dated closes and keeps cents integral for a fractional quantity', () => {
    const fractional: JournalTrade = {
      side: 'long',
      quantity: 1.5,
      multiplier: 1,
      entryPriceCents: 100,
      exitPriceCents: 200,
      feesCents: 1,
      stopPriceCents: null,
      openedAt: '2026-03-01T15:00:00.000Z',
      closedAt: '2026-03-02T15:00:00.000Z',
      closedOn: null,
    };
    const curve = equityCurve([fractional, closed(50, '2026-03-01')]);
    expect(curve).toEqual([
      { tradeCount: 0, equityCents: 0 },
      { tradeCount: 1, equityCents: 50 },
      { tradeCount: 2, equityCents: 199 },
    ]);
    expect(curve.every((point) => Number.isSafeInteger(point.equityCents))).toBe(true);
  });
});

describe('plotEquity', () => {
  const size = { width: 100, height: 100, padding: 10 };

  it('draws a gain upward and keeps zero on the baseline', () => {
    const plot = plotEquity(
      [
        { tradeCount: 0, equityCents: 0 },
        { tradeCount: 1, equityCents: 100 },
      ],
      size,
    );
    expect(plot.line[0]).toEqual({ x: 10, y: 90 });
    expect(plot.line[1]).toEqual({ x: 90, y: 10 });
    expect(plot.zeroY).toBe(90);
    expect(polylinePoints(plot.line)).toBe('10,90 90,10');
  });

  it('places a loss below the zero line and a later recovery above it', () => {
    const plot = plotEquity(
      [
        { tradeCount: 0, equityCents: 0 },
        { tradeCount: 1, equityCents: -50 },
        { tradeCount: 2, equityCents: 50 },
      ],
      size,
    );
    expect(plot.line.map((point) => point.y)).toEqual([50, 90, 10]);
    expect(plot.zeroY).toBe(50);
    expect(plot.line.map((point) => point.x)).toEqual([10, 50, 90]);
  });

  it('draws a flat zero curve through the middle', () => {
    const plot = plotEquity(
      [
        { tradeCount: 0, equityCents: 0 },
        { tradeCount: 1, equityCents: 0 },
      ],
      size,
    );
    expect(plot.line).toEqual([
      { x: 10, y: 50 },
      { x: 90, y: 50 },
    ]);
    expect(plot.zeroY).toBe(50);
  });

  it('returns no line when the size is not drawable', () => {
    const points = [{ tradeCount: 0, equityCents: 0 }];
    expect(plotEquity(points, { width: 0, height: 100, padding: 8 }).line).toEqual([]);
    expect(plotEquity([], size).line).toEqual([]);
  });
});
