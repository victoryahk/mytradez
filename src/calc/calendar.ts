import { tradePnl, type TradeCalcInput } from './trade';

export type CalendarTrade = TradeCalcInput & {
  id: string;
};

export type DayTone = 'positive' | 'negative' | 'neutral' | 'none';

export type MonthDay = {
  /** Calendar day, YYYY-MM-DD, in the timezone passed to {@link monthCalendar}. */
  date: string;
  inMonth: boolean;
  pnlCents: number;
  tradeCount: number;
  tone: DayTone;
  tradeIds: string[];
};

export type MonthWeek = {
  days: [MonthDay, MonthDay, MonthDay, MonthDay, MonthDay, MonthDay, MonthDay];
  /** Sum of the in-month days in this week. */
  pnlCents: number;
  tradeCount: number;
};

export type MonthCalendar = {
  year: number;
  /** 1 through 12. */
  month: number;
  weeks: MonthWeek[];
};

type DayBucket = {
  pnlCents: number;
  tradeIds: string[];
};

/** Sunday is 0, matching `Date` weekday numbers. */
const WEEK_START = 0;

export function calendarDay(isoTimestamp: string, timeZone: string): string {
  const instant = new Date(isoTimestamp);
  if (Number.isNaN(instant.getTime())) {
    throw new Error('Closed time must be a valid date');
  }
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(instant);
  } catch (error) {
    if (error instanceof RangeError) {
      throw new Error('Calendar timezone is not recognized');
    }
    throw error;
  }
  const year = part(parts, 'year');
  const month = part(parts, 'month');
  const day = part(parts, 'day');
  return `${year}-${month}-${day}`;
}

export function monthCalendar(args: {
  year: number;
  month: number;
  timeZone: string;
  trades: readonly CalendarTrade[];
}): MonthCalendar {
  const { year, month, timeZone } = args;
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('Calendar month must be a real year and month');
  }
  const buckets = new Map<string, DayBucket>();
  for (const trade of args.trades) {
    const result = tradePnl(trade);
    if (result.isOpen || result.pnlCents == null || trade.closedAt == null) {
      continue;
    }
    const date = calendarDay(trade.closedAt, timeZone);
    const bucket = buckets.get(date);
    if (bucket) {
      bucket.pnlCents += result.pnlCents;
      bucket.tradeIds.push(trade.id);
    } else {
      buckets.set(date, { pnlCents: result.pnlCents, tradeIds: [trade.id] });
    }
  }

  const count = daysInMonth(year, month);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leading = (firstWeekday - WEEK_START + 7) % 7;
  const cells = leading + count;
  const weekCount = Math.ceil(cells / 7);
  const weeks: MonthWeek[] = [];
  for (let weekIndex = 0; weekIndex < weekCount; weekIndex += 1) {
    const days: MonthDay[] = [];
    let weekPnl = 0;
    let weekTrades = 0;
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const offset = weekIndex * 7 + weekday - leading;
      const date = shiftDate(year, month, offset);
      const inMonth = offset >= 0 && offset < count;
      const bucket = inMonth ? buckets.get(date) : undefined;
      const day = toDay(date, inMonth, bucket);
      if (inMonth) {
        weekPnl += day.pnlCents;
        weekTrades += day.tradeCount;
      }
      days.push(day);
    }
    weeks.push({
      days: days as MonthWeek['days'],
      pnlCents: weekPnl,
      tradeCount: weekTrades,
    });
  }
  return { year, month, weeks };
}

function toDay(date: string, inMonth: boolean, bucket: DayBucket | undefined): MonthDay {
  if (!inMonth || !bucket) {
    return { date, inMonth, pnlCents: 0, tradeCount: 0, tone: 'none', tradeIds: [] };
  }
  return {
    date,
    inMonth,
    pnlCents: bucket.pnlCents,
    tradeCount: bucket.tradeIds.length,
    tone: toneOf(bucket.pnlCents),
    tradeIds: bucket.tradeIds,
  };
}

function toneOf(pnlCents: number): DayTone {
  if (pnlCents > 0) {
    return 'positive';
  }
  if (pnlCents < 0) {
    return 'negative';
  }
  return 'neutral';
}

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  const value = parts.find((item) => item.type === type)?.value;
  if (!value) {
    throw new Error('Could not read the calendar day');
  }
  return value;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function shiftDate(year: number, month: number, offset: number): string {
  const date = new Date(Date.UTC(year, month - 1, 1 + offset));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
