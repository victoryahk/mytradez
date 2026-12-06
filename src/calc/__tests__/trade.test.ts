import type { Side } from '../../model';
import { tradePnl, type TradeCalcInput } from '../trade';

const OPENED = '2026-01-01T14:00:00.000Z';
const CLOSED = '2026-01-01T16:30:00.000Z';

function trade(overrides: Partial<TradeCalcInput> = {}): TradeCalcInput {
  return {
    side: 'long',
    quantity: 10,
    multiplier: 1,
    entryPriceCents: 1000,
    exitPriceCents: 1100,
    feesCents: 0,
    stopPriceCents: null,
    openedAt: OPENED,
    closedAt: CLOSED,
    ...overrides,
  };
}

describe('tradePnl', () => {
  it('computes a long stock profit in cents and percent', () => {
    const result = tradePnl(trade());
    expect(result.isOpen).toBe(false);
    expect(result.pnlCents).toBe(1000);
    expect(result.pnlPercent).toBe(10);
    expect(result.holdMs).toBe(2.5 * 60 * 60 * 1000);
  });

  it('computes a long stock loss', () => {
    const result = tradePnl(trade({ exitPriceCents: 900 }));
    expect(result.pnlCents).toBe(-1000);
    expect(result.pnlPercent).toBe(-10);
  });

  it('computes a short stock profit', () => {
    const result = tradePnl(trade({ side: 'short', exitPriceCents: 900 }));
    expect(result.pnlCents).toBe(1000);
    expect(result.pnlPercent).toBe(10);
  });

  it('computes a short stock loss', () => {
    const result = tradePnl(trade({ side: 'short', exitPriceCents: 1200 }));
    expect(result.pnlCents).toBe(-2000);
    expect(result.pnlPercent).toBe(-20);
  });

  it('subtracts fees once, without multiplying them', () => {
    const result = tradePnl(trade({ feesCents: 200 }));
    expect(result.pnlCents).toBe(800);
    expect(result.pnlPercent).toBe(8);
  });

  it('turns a gross winner into a loss when fees exceed the move', () => {
    const result = tradePnl(trade({ exitPriceCents: 1010, quantity: 1, feesCents: 2000 }));
    expect(result.pnlCents).toBe(-1990);
  });

  it('applies the option multiplier of 100', () => {
    const result = tradePnl(
      trade({
        quantity: 2,
        multiplier: 100,
        entryPriceCents: 150,
        exitPriceCents: 200,
        feesCents: 130,
      }),
    );
    expect(result.pnlCents).toBe(9870);
    expect(result.pnlPercent).toBeCloseTo(32.9, 10);
  });

  it('applies the multiplier to a short option', () => {
    const result = tradePnl(
      trade({
        side: 'short',
        quantity: 1,
        multiplier: 100,
        entryPriceCents: 250,
        exitPriceCents: 100,
        feesCents: 65,
      }),
    );
    expect(result.pnlCents).toBe(14935);
    expect(result.pnlPercent).toBeCloseTo(59.74, 10);
  });

  it('returns null percent when entry notional is zero', () => {
    const result = tradePnl(trade({ entryPriceCents: 0, exitPriceCents: 100, quantity: 1 }));
    expect(result.pnlCents).toBe(100);
    expect(result.pnlPercent).toBeNull();
  });

  it('treats a zero exit as a closed total loss, not an open trade', () => {
    const result = tradePnl(trade({ entryPriceCents: 100, exitPriceCents: 0, quantity: 1 }));
    expect(result.isOpen).toBe(false);
    expect(result.pnlCents).toBe(-100);
    expect(result.pnlPercent).toBe(-100);
  });

  it('returns no realized figures for an open trade', () => {
    const result = tradePnl(
      trade({
        exitPriceCents: null,
        closedAt: null,
        stopPriceCents: 900,
      }),
    );
    expect(result).toEqual({
      pnlCents: null,
      pnlPercent: null,
      rMultiple: null,
      holdMs: null,
      isOpen: true,
    });
  });

  it('computes R from the absolute distance to the stop', () => {
    const long = tradePnl(trade({ stopPriceCents: 950 }));
    expect(long.rMultiple).toBe(2);

    const short = tradePnl(
      trade({ side: 'short', exitPriceCents: 900, stopPriceCents: 1050 }),
    );
    expect(short.rMultiple).toBe(2);

    const stopBeyondEntry = tradePnl(trade({ stopPriceCents: 1200 }));
    expect(stopBeyondEntry.rMultiple).toBe(0.5);
  });

  it('returns null R when there is no stop or the stop equals entry', () => {
    expect(tradePnl(trade()).rMultiple).toBeNull();
    expect(tradePnl(trade({ stopPriceCents: 1000 })).rMultiple).toBeNull();
    expect(tradePnl(trade({ exitPriceCents: null, stopPriceCents: 900 })).rMultiple).toBeNull();
  });

  it('counts a price-flat trade with no fees as break-even, including R of zero', () => {
    const result = tradePnl(trade({ exitPriceCents: 1000, stopPriceCents: 900 }));
    expect(result.pnlCents).toBe(0);
    expect(result.pnlPercent).toBe(0);
    expect(result.rMultiple).toBe(0);
  });

  it('counts a price-flat trade with fees as a loss', () => {
    const result = tradePnl(trade({ exitPriceCents: 1000, feesCents: 50 }));
    expect(result.pnlCents).toBe(-50);
  });

  it('supports fractional share quantities', () => {
    const result = tradePnl(
      trade({ quantity: 0.5, entryPriceCents: 10000, exitPriceCents: 11000 }),
    );
    expect(result.pnlCents).toBe(500);
    expect(result.pnlPercent).toBe(10);
  });

  it('rounds a half-cent price gap away from zero', () => {
    const result = tradePnl(
      trade({ quantity: 0.5, entryPriceCents: 100, exitPriceCents: 99, feesCents: 0 }),
    );
    expect(result.pnlCents).toBe(-1);
  });

  it('rounds fractional-share half cents away from zero on P&L, notional, and risk', () => {
    const reported = tradePnl(
      trade({
        quantity: 1.001,
        entryPriceCents: 10000,
        exitPriceCents: 10500,
        feesCents: 0,
        openedAt: null,
        closedAt: null,
      }),
    );
    expect(reported.pnlCents).toBe(501);
    expect(reported.holdMs).toBeNull();

    const loss = tradePnl(
      trade({ quantity: 1.001, entryPriceCents: 10500, exitPriceCents: 10000, feesCents: 0 }),
    );
    expect(loss.pnlCents).toBe(-501);

    const priced = tradePnl(
      trade({
        quantity: 1.001,
        entryPriceCents: 500,
        exitPriceCents: 1500,
        stopPriceCents: 0,
        feesCents: 0,
      }),
    );
    expect(priced.pnlCents).toBe(1001);
    expect(priced.pnlPercent).toBeCloseTo((1001 / 501) * 100, 10);
    expect(priced.rMultiple).toBeCloseTo(1001 / 501, 10);

    expect(
      tradePnl(trade({ quantity: 0.009, entryPriceCents: 0, exitPriceCents: 1500 })).pnlCents,
    ).toBe(14);
    expect(
      tradePnl(trade({ quantity: 1.003, entryPriceCents: 0, exitPriceCents: 1500 })).pnlCents,
    ).toBe(1505);
  });

  it('returns null hold time when timestamps are missing, invalid, or reversed', () => {
    expect(tradePnl(trade({ closedAt: null })).holdMs).toBeNull();
    expect(tradePnl(trade({ openedAt: null })).holdMs).toBeNull();
    expect(tradePnl(trade({ closedAt: 'not-a-date' })).holdMs).toBeNull();
    expect(tradePnl(trade({ closedAt: '2025-12-31T00:00:00.000Z' })).holdMs).toBeNull();
    expect(tradePnl(trade({ closedAt: null })).pnlCents).toBe(1000);
  });

  it('rejects invalid numbers instead of dividing by them', () => {
    expect(() => tradePnl(trade({ side: 'flat' as Side }))).toThrow(/side/i);
    expect(() => tradePnl(trade({ quantity: 0 }))).toThrow(/quantity/i);
    expect(() => tradePnl(trade({ multiplier: 0 }))).toThrow(/multiplier/i);
    expect(() => tradePnl(trade({ feesCents: -1 }))).toThrow(/fees/i);
    expect(() => tradePnl(trade({ entryPriceCents: -1 }))).toThrow(/entry price/i);
    expect(() => tradePnl(trade({ entryPriceCents: 1.5 }))).toThrow(/entry price/i);
    expect(() => tradePnl(trade({ exitPriceCents: Number.NaN }))).toThrow(/exit price/i);
    expect(() => tradePnl(trade({ exitPriceCents: null, entryPriceCents: -5 }))).toThrow(
      /entry price/i,
    );
  });
});
