import { tradePnl } from '../../calc';
import { toCalcInput } from '../calcInput';
import type { Trade } from '../types';

function stored(overrides: Partial<Trade> = {}): Trade {
  return {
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
    targetPriceCents: null,
    feesCents: 130,
    openedAt: '2026-01-01T14:00:00.000Z',
    closedAt: '2026-01-01T16:00:00.000Z',
    notes: '',
    screenshotPath: null,
    underlying: 'TEST',
    optionType: 'call',
    strikeCents: 5000,
    expiration: '2026-02-20',
    createdAt: '2026-01-01T14:00:00.000Z',
    updatedAt: '2026-01-01T16:00:00.000Z',
    ...overrides,
  };
}

describe('toCalcInput', () => {
  it('converts milli-quantity back to shares or contracts', () => {
    const input = toCalcInput(stored(), '2026-01-01');
    expect(input.quantity).toBe(2.5);
    expect(input.multiplier).toBe(100);
    expect(input.entryPriceCents).toBe(150);
    expect(input.closedOn).toBe('2026-01-01');
    expect(tradePnl(input).pnlCents).toBe((200 - 150) * 2.5 * 100 - 130);
  });

  it('keeps a 1001 milli-share half cent exact after conversion', () => {
    const input = toCalcInput(
      stored({
        instrument: 'stock',
        quantityMilli: 1001,
        multiplier: 1,
        entryPriceCents: 10000,
        exitPriceCents: 10500,
        stopPriceCents: null,
        feesCents: 0,
        optionType: null,
        strikeCents: null,
        expiration: null,
        underlying: null,
      }),
    );
    expect(input.quantity).toBe(1.001);
    expect(tradePnl(input).pnlCents).toBe(501);
  });
});
