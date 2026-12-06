import type { Side } from '../model';
import { scaledCents } from './money';

export type TradeCalcInput = {
  side: Side;
  /** Shares or option contracts. Must be greater than zero. */
  quantity: number;
  /** Stocks use 1. Standard equity options use 100. */
  multiplier: number;
  entryPriceCents: number;
  /** Null while the trade is still open. */
  exitPriceCents: number | null;
  /** Commission and fees, in cents. Subtracted once. */
  feesCents: number;
  /** Null when no stop was recorded. */
  stopPriceCents: number | null;
  openedAt: string | null;
  closedAt: string | null;
};

export type TradeCalcResult = {
  /** Realized P&L in cents. Null while the trade is open. */
  pnlCents: number | null;
  /** Realized P&L as percent of entry notional. 10 means 10%. */
  pnlPercent: number | null;
  /**
   * Realized P&L divided by the absolute entry-to-stop risk.
   * Null when the trade is open, no stop was recorded, or risk is zero.
   */
  rMultiple: number | null;
  /** Completed hold, in milliseconds. Null when it cannot be computed. */
  holdMs: number | null;
  isOpen: boolean;
};

export function tradePnl(input: TradeCalcInput): TradeCalcResult {
  assertTradeCalcInput(input);
  const open: TradeCalcResult = {
    pnlCents: null,
    pnlPercent: null,
    rMultiple: null,
    holdMs: null,
    isOpen: true,
  };
  if (input.exitPriceCents == null) {
    return open;
  }

  const priceGap = priceDelta(input.side, input.entryPriceCents, input.exitPriceCents);
  const pnlCents = scaledCents(priceGap, input.quantity, input.multiplier) - input.feesCents;
  const notionalCents = scaledCents(input.entryPriceCents, input.quantity, input.multiplier);
  if (!Number.isSafeInteger(pnlCents)) {
    throw new Error('Cent amount is outside the safe integer range');
  }
  return {
    pnlCents,
    pnlPercent: notionalCents === 0 ? null : (pnlCents / notionalCents) * 100,
    rMultiple: rMultiple(input, pnlCents),
    holdMs: completedHoldMs(input.openedAt, input.closedAt),
    isOpen: false,
  };
}

function rMultiple(input: TradeCalcInput, pnlCents: number): number | null {
  if (input.stopPriceCents == null) {
    return null;
  }
  const riskCents = scaledCents(
    Math.abs(input.entryPriceCents - input.stopPriceCents),
    input.quantity,
    input.multiplier,
  );
  if (riskCents === 0) {
    return null;
  }
  return pnlCents / riskCents;
}

function completedHoldMs(openedAt: string | null, closedAt: string | null): number | null {
  if (openedAt == null || closedAt == null) {
    return null;
  }
  const opened = Date.parse(openedAt);
  const closed = Date.parse(closedAt);
  if (!Number.isFinite(opened) || !Number.isFinite(closed) || closed < opened) {
    return null;
  }
  return closed - opened;
}

function priceDelta(side: Side, entryPriceCents: number, exitPriceCents: number): number {
  switch (side) {
    case 'long':
      return exitPriceCents - entryPriceCents;
    case 'short':
      return entryPriceCents - exitPriceCents;
    default: {
      const unexpected: never = side;
      throw new Error(`Unknown side: ${String(unexpected)}`);
    }
  }
}

function assertTradeCalcInput(input: TradeCalcInput): void {
  switch (input.side) {
    case 'long':
    case 'short':
      break;
    default: {
      const unexpected: never = input.side;
      throw new Error(`Unknown side: ${String(unexpected)}`);
    }
  }
  assertPositive('Quantity', input.quantity);
  if (!Number.isSafeInteger(input.multiplier) || input.multiplier <= 0) {
    throw new Error('Multiplier must be a positive integer');
  }
  assertCents('Entry price', input.entryPriceCents);
  assertCents('Fees', input.feesCents);
  if (input.stopPriceCents != null) {
    assertCents('Stop price', input.stopPriceCents);
  }
  if (input.exitPriceCents != null) {
    assertCents('Exit price', input.exitPriceCents);
  }
}

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a finite number greater than zero`);
  }
}

function assertCents(name: string, value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${name} must be an integer number of cents`);
  }
  if (value < 0) {
    throw new Error(`${name} cannot be negative`);
  }
}
