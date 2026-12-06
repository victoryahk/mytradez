import { tradePnl, type TradeCalcResult } from '../calc';
import { toCalcInput, type Trade } from '../db';

export function tradeResult(trade: Trade): TradeCalcResult | null {
  try {
    return tradePnl(toCalcInput(trade));
  } catch {
    return null;
  }
}
