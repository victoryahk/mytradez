import { roundCents } from './money';
import { tradePnl, type TradeCalcInput } from './trade';

export type JournalTrade = TradeCalcInput & {
  /**
   * Calendar day the trade closed, YYYY-MM-DD.
   * The caller chooses the timezone. Omitted trades stay in the totals and
   * out of the daily buckets.
   */
  closedOn?: string | null;
};

export type AggregateStats = {
  closedCount: number;
  openCount: number;
  winCount: number;
  lossCount: number;
  breakEvenCount: number;
  /** Wins divided by closed trades. Null when nothing has closed. */
  winRate: number | null;
  avgWinCents: number | null;
  /** Mean of losing trades. Negative when present. */
  avgLossCents: number | null;
  /**
   * Gross wins divided by the absolute gross loss.
   * Null when there is no losing P&L, including an empty or all-winner sample.
   */
  profitFactor: number | null;
  /** Mean realized P&L per closed trade, in cents. */
  expectancyCents: number | null;
  /** Mean R of closed trades that have a stop. Null when none do. */
  avgR: number | null;
  largestWinCents: number | null;
  largestLossCents: number | null;
  /** Largest peak-to-trough drop on the closed-trade equity curve, in cents. */
  maxDrawdownCents: number;
  totalPnlCents: number;
};

export type EquityPoint = {
  /** Closed trades included. The first point is zero, before any trade. */
  tradeCount: number;
  equityCents: number;
};

export type DailyPnlBucket = {
  date: string;
  pnlCents: number;
  tradeCount: number;
};

export type ComplianceEntry = {
  /** True when every checked rule on the trade was followed. */
  compliant: boolean;
  pnlCents: number;
};

export type RuleCompliance = {
  compliant: { tradeCount: number; totalPnlCents: number };
  broken: { tradeCount: number; totalPnlCents: number };
  /** Compliant trades divided by trades in the split. Null when the split is empty. */
  compliantRate: number | null;
};

type ClosedTrade = {
  pnlCents: number;
  rMultiple: number | null;
  closedOn: string | null;
  index: number;
};

/**
 * Stats use closed trades only. Break-even trades sit in the win-rate
 * denominator and in expectancy, and in neither average.
 */
export function aggregateStats(trades: readonly JournalTrade[]): AggregateStats {
  const { closed, openCount } = partition(trades);
  const wins = closed.filter((trade) => trade.pnlCents > 0);
  const losses = closed.filter((trade) => trade.pnlCents < 0);
  const grossWin = sum(wins);
  const grossLoss = sum(losses);
  const totalPnlCents = sum(closed);
  const rValues = closed
    .map((trade) => trade.rMultiple)
    .filter((value): value is number => value != null);

  return {
    closedCount: closed.length,
    openCount,
    winCount: wins.length,
    lossCount: losses.length,
    breakEvenCount: closed.length - wins.length - losses.length,
    winRate: closed.length === 0 ? null : wins.length / closed.length,
    avgWinCents: meanCents(wins.map((trade) => trade.pnlCents)),
    avgLossCents: meanCents(losses.map((trade) => trade.pnlCents)),
    profitFactor: grossLoss === 0 ? null : grossWin / Math.abs(grossLoss),
    expectancyCents: closed.length === 0 ? null : roundCents(totalPnlCents / closed.length),
    avgR: mean(rValues),
    largestWinCents: extreme(wins.map((trade) => trade.pnlCents), 'max'),
    largestLossCents: extreme(losses.map((trade) => trade.pnlCents), 'min'),
    maxDrawdownCents: maxDrawdown(closed),
    totalPnlCents,
  };
}

export function dailyPnl(trades: readonly JournalTrade[]): DailyPnlBucket[] {
  const { closed } = partition(trades);
  const dated = closed
    .filter((trade) => trade.closedOn != null)
    .sort(byDateThenIndex);
  const buckets = new Map<string, DailyPnlBucket>();
  for (const trade of dated) {
    const date = trade.closedOn;
    if (date == null) {
      continue;
    }
    const existing = buckets.get(date);
    if (existing) {
      existing.pnlCents += trade.pnlCents;
      existing.tradeCount += 1;
    } else {
      buckets.set(date, { date, pnlCents: trade.pnlCents, tradeCount: 1 });
    }
  }
  return [...buckets.values()].sort((a, b) => compareText(a.date, b.date));
}

/** Cumulative closed P&L, ordered like the drawdown curve. Open trades are omitted. */
export function equityCurve(trades: readonly JournalTrade[]): EquityPoint[] {
  const { closed } = partition(trades);
  const ordered = [...closed].sort(byDateThenIndex);
  const points: EquityPoint[] = [{ tradeCount: 0, equityCents: 0 }];
  let equity = 0;
  for (const trade of ordered) {
    equity = roundCents(equity + trade.pnlCents);
    points.push({ tradeCount: points.length, equityCents: equity });
  }
  return points;
}

export function ruleCompliance(entries: readonly ComplianceEntry[]): RuleCompliance {
  let compliantCount = 0;
  let compliantPnlCents = 0;
  let brokenCount = 0;
  let brokenPnlCents = 0;
  for (const entry of entries) {
    if (typeof entry.compliant !== 'boolean' || !Number.isSafeInteger(entry.pnlCents)) {
      throw new Error('Compliance entries need a boolean flag and integer P&L cents');
    }
    if (entry.compliant) {
      compliantCount += 1;
      compliantPnlCents += entry.pnlCents;
    } else {
      brokenCount += 1;
      brokenPnlCents += entry.pnlCents;
    }
  }
  const total = compliantCount + brokenCount;
  return {
    compliant: { tradeCount: compliantCount, totalPnlCents: compliantPnlCents },
    broken: { tradeCount: brokenCount, totalPnlCents: brokenPnlCents },
    compliantRate: total === 0 ? null : compliantCount / total,
  };
}

function partition(trades: readonly JournalTrade[]): { closed: ClosedTrade[]; openCount: number } {
  const closed: ClosedTrade[] = [];
  let openCount = 0;
  trades.forEach((trade, index) => {
    const result = tradePnl(trade);
    if (result.isOpen || result.pnlCents == null) {
      if (result.isOpen) {
        openCount += 1;
      }
      return;
    }
    const closedOn = trade.closedOn?.trim() ?? '';
    closed.push({
      pnlCents: result.pnlCents,
      rMultiple: result.rMultiple,
      closedOn: closedOn.length === 0 ? null : closedOn,
      index,
    });
  });
  return { closed, openCount };
}

function maxDrawdown(trades: readonly ClosedTrade[]): number {
  const ordered = [...trades].sort(byDateThenIndex);
  let equity = 0;
  let peak = 0;
  let worst = 0;
  for (const trade of ordered) {
    equity += trade.pnlCents;
    if (equity > peak) {
      peak = equity;
    }
    const drop = peak - equity;
    if (drop > worst) {
      worst = drop;
    }
  }
  return worst;
}

function byDateThenIndex(a: ClosedTrade, b: ClosedTrade): number {
  const compared = compareText(a.closedOn ?? '\uffff', b.closedOn ?? '\uffff');
  if (compared !== 0) {
    return compared;
  }
  return a.index - b.index;
}

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function sum(trades: readonly ClosedTrade[]): number {
  return trades.reduce((total, trade) => total + trade.pnlCents, 0);
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  return values.reduce((total, value) => total + value, 0) / values.length;
}

/** Whole cents. A half cent rounds away from zero, including a negative half. */
function meanCents(values: readonly number[]): number | null {
  const value = mean(values);
  return value == null ? null : roundCents(value);
}

function extreme(values: readonly number[], which: 'min' | 'max'): number | null {
  if (values.length === 0) {
    return null;
  }
  return which === 'max' ? Math.max(...values) : Math.min(...values);
}
