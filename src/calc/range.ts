export const STATS_RANGES = ['all', 'month', 'last30', 'year'] as const;

export type StatsRange = (typeof STATS_RANGES)[number];

export type StatsCandidate = {
  /** Close day, YYYY-MM-DD. Null while the trade is open. */
  closedOn: string | null;
  /** Open day, YYYY-MM-DD. Used when the trade has not closed. */
  openedOn: string | null;
  tagIds: readonly string[];
};

export type StatsView = {
  range: StatsRange;
  /** Null keeps every tag. */
  tagId: string | null;
  /** YYYY-MM-DD in the caller's timezone. */
  today: string;
};

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Inclusive calendar-day window.
 * `last30` is the 30 days ending on `today`. `all` has no window.
 */
export function statsRangeBounds(range: StatsRange, today: string): { start: string; end: string } | null {
  assertCalendarDay(today);
  switch (range) {
    case 'all':
      return null;
    case 'month':
      return { start: `${today.slice(0, 7)}-01`, end: endOfMonth(today) };
    case 'last30':
      return { start: shiftCalendarDay(today, -29), end: today };
    case 'year':
      return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` };
    default: {
      const unexpected: never = range;
      throw new Error(`Unknown stats range: ${String(unexpected)}`);
    }
  }
}

/**
 * Closed trades are kept by their close day. Open trades are kept by their
 * open day so they can be counted apart from the closed figures.
 * A tag keeps a trade that includes that tag.
 */
export function selectStatsTrades<T extends StatsCandidate>(
  trades: readonly T[],
  view: StatsView,
): T[] {
  const bounds = statsRangeBounds(view.range, view.today);
  return trades.filter((trade) => {
    if (view.tagId != null && !trade.tagIds.includes(view.tagId)) {
      return false;
    }
    if (bounds == null) {
      return true;
    }
    const day = trade.closedOn ?? trade.openedOn;
    if (day == null || !DAY.test(day)) {
      return false;
    }
    return day >= bounds.start && day <= bounds.end;
  });
}

function endOfMonth(day: string): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  return formatUtc(new Date(Date.UTC(year, month, 0)));
}

function shiftCalendarDay(day: string, deltaDays: number): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const date = Number(day.slice(8, 10));
  return formatUtc(new Date(Date.UTC(year, month - 1, date + deltaDays)));
}

function formatUtc(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function assertCalendarDay(day: string): void {
  const match = DAY.exec(day);
  if (!match) {
    throw new Error('Calendar day must be YYYY-MM-DD');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, date));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== date) {
    throw new Error('Calendar day must be a real date');
  }
}
