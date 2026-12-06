import type { AggregateStats, StatsRange } from '../calc';
import { formatR, formatSignedCents } from './format';

export type StatsTone = 'positive' | 'negative' | 'neutral' | 'empty';

export type StatsFigure = {
  label: string;
  value: string;
  tone: StatsTone;
  wide: boolean;
};

export function statsRangeLabel(range: StatsRange): string {
  switch (range) {
    case 'all':
      return 'All';
    case 'month':
      return 'This month';
    case 'last30':
      return 'Last 30 days';
    case 'year':
      return 'This year';
    default: {
      const unexpected: never = range;
      throw new Error(`Unknown stats range: ${String(unexpected)}`);
    }
  }
}

export function statsFigures(stats: AggregateStats): StatsFigure[] {
  return [
    figure('Net P&L', money(stats.totalPnlCents), moneyTone(stats.totalPnlCents), true),
    figure('Win rate', winRate(stats.winRate), stats.winRate == null ? 'empty' : 'neutral'),
    figure('Trades', String(stats.closedCount), 'neutral'),
    figure('Average win', money(stats.avgWinCents), stats.avgWinCents == null ? 'empty' : 'positive'),
    figure('Average loss', money(stats.avgLossCents), stats.avgLossCents == null ? 'empty' : 'negative'),
    figure(
      'Profit factor',
      profitFactor(stats.profitFactor),
      stats.profitFactor == null ? 'empty' : 'neutral',
    ),
    figure('Average R', stats.avgR == null ? '—' : formatR(stats.avgR), stats.avgR == null ? 'empty' : 'neutral'),
    figure('Best trade', money(stats.largestWinCents), stats.largestWinCents == null ? 'empty' : 'positive'),
    figure('Worst trade', money(stats.largestLossCents), stats.largestLossCents == null ? 'empty' : 'negative'),
  ];
}

export function statsEmptyCopy(filter: { range: boolean; tag: boolean }): { title: string; body: string } {
  if (!filter.range && !filter.tag) {
    return {
      title: 'No closed trades yet',
      body: 'Close a trade and its result will show up here.',
    };
  }
  let body = 'No closed trades match this range.';
  if (filter.range && filter.tag) {
    body = 'No closed trades match this range and tag.';
  } else if (filter.tag) {
    body = 'No closed trades match this tag.';
  }
  return { title: 'Nothing closed in this view', body };
}

export function openTradesNote(openCount: number): string | null {
  if (openCount <= 0) {
    return null;
  }
  if (openCount === 1) {
    return '1 open trade is not included.';
  }
  return `${openCount} open trades are not included.`;
}

function figure(label: string, value: string, tone: StatsTone, wide = false): StatsFigure {
  return { label, value, tone, wide };
}

function money(cents: number | null): string {
  return cents == null ? '—' : formatSignedCents(cents);
}

function moneyTone(cents: number): StatsTone {
  if (cents > 0) {
    return 'positive';
  }
  if (cents < 0) {
    return 'negative';
  }
  return 'neutral';
}

function winRate(rate: number | null): string {
  if (rate == null || !Number.isFinite(rate)) {
    return '—';
  }
  return `${(rate * 100).toFixed(1)}%`;
}

function profitFactor(value: number | null): string {
  if (value == null || !Number.isFinite(value)) {
    return '—';
  }
  return value.toFixed(2);
}
