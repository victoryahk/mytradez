import type { Instrument, Side } from '../model';

export function sideLabel(side: Side): string {
  switch (side) {
    case 'long':
      return 'Long';
    case 'short':
      return 'Short';
    default: {
      const unexpected: never = side;
      throw new Error(`Unknown side: ${String(unexpected)}`);
    }
  }
}

export function instrumentLabel(instrument: Instrument): string {
  switch (instrument) {
    case 'stock':
      return 'Stock';
    case 'option':
      return 'Option';
    case 'crypto':
      return 'Crypto';
    case 'other':
      return 'Other';
    default: {
      const unexpected: never = instrument;
      throw new Error(`Unknown instrument: ${String(unexpected)}`);
    }
  }
}

export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new Error('Cent amount must be a whole number of cents');
  }
  const absolute = Math.abs(cents);
  const dollars = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  return `$${dollars}.${String(remainder).padStart(2, '0')}`;
}

export function formatSignedCents(cents: number): string {
  if (cents === 0) {
    return '$0.00';
  }
  const sign = cents > 0 ? '+' : '−';
  return `${sign}${formatCents(cents)}`;
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}

export function formatR(value: number): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(2)}R`;
}

export function formatHold(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDayLabel(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) {
    return day;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatPriceInput(cents: number): string {
  const absolute = Math.abs(cents);
  const dollars = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  if (remainder === 0) {
    return String(dollars);
  }
  return `${dollars}.${String(remainder).padStart(2, '0')}`;
}

export function tradeRowLabel(symbol: string, side: string, status: string, pnl: string): string {
  return `${symbol}, ${side}, ${status}, ${pnl}`;
}

export function formatQuantityInput(quantityMilli: number): string {
  const whole = Math.trunc(quantityMilli / 1000);
  const fraction = Math.abs(quantityMilli % 1000);
  if (fraction === 0) {
    return String(whole);
  }
  const digits = String(fraction).padStart(3, '0').replace(/0+$/, '');
  return `${whole}.${digits}`;
}
