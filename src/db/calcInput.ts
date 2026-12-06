import type { JournalTrade } from '../calc';
import { milliToQuantity } from './quantity';
import type { Trade } from './types';

export function toCalcInput(trade: Trade, closedOn?: string | null): JournalTrade {
  return {
    side: trade.side,
    quantity: milliToQuantity(trade.quantityMilli),
    multiplier: trade.multiplier,
    entryPriceCents: trade.entryPriceCents,
    exitPriceCents: trade.exitPriceCents,
    feesCents: trade.feesCents,
    stopPriceCents: trade.stopPriceCents,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt,
    closedOn,
  };
}
