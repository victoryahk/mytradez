import { milliToQuantity } from '../db/quantity';
import type { NewTrade } from '../db/types';
import {
  multiplierForInstrument,
  normalizeTicker,
  parseScreenshotPath,
  parseTradeInput,
  tickerMessage,
} from '../db/validate';
import type { Instrument, OptionType, Side } from '../model';
import { formatPriceInput, formatQuantityInput } from './format';

export { normalizeTicker };

export type TradeFormValues = {
  symbol: string;
  instrument: Instrument | '';
  side: Side | '';
  quantity: string;
  entryPrice: string;
  openedAt: string;
  exitPrice: string;
  closedAt: string;
  fees: string;
  stopPrice: string;
  targetPrice: string;
  notes: string;
  screenshotPath: string;
  underlying: string;
  optionType: OptionType | '';
  strike: string;
  expiration: string;
  tagIds: string[];
};

export type TradeField = keyof TradeFormValues | 'form';

export type TradeFormErrors = Partial<Record<TradeField, string>> & {
  formDetail?: string;
};

export type TradeErrorCopy = {
  message: string;
  detail: string;
};

export type ValidTradeForm = {
  trade: NewTrade;
  tagIds: string[];
};

export type TradeFormResult =
  | { ok: true; value: ValidTradeForm }
  | { ok: false; errors: TradeFormErrors };

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Phone keyboard settings that stop iOS from rewriting a ticker. */
export const tickerFieldProps = {
  autoCapitalize: 'characters',
  autoCorrect: false,
  autoComplete: 'off',
  spellCheck: false,
  keyboardType: 'ascii-capable',
  textContentType: 'none',
} as const;

export const numberFieldProps = {
  keyboardType: 'decimal-pad',
  inputMode: 'decimal',
} as const;

const MORE_DETAIL_FIELDS = [
  'instrument',
  'fees',
  'stopPrice',
  'targetPrice',
  'notes',
  'screenshotPath',
  'underlying',
  'optionType',
  'strike',
  'expiration',
  'closedAt',
] as const satisfies readonly TradeField[];
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;

type Read<T> = { ok: true; value: T } | { ok: false; error: string };

export function emptyTradeForm(now = new Date()): TradeFormValues {
  return {
    symbol: '',
    instrument: 'stock',
    side: 'long',
    quantity: '',
    entryPrice: '',
    openedAt: formatTimestamp(now),
    exitPrice: '',
    closedAt: '',
    fees: '',
    stopPrice: '',
    targetPrice: '',
    notes: '',
    screenshotPath: '',
    underlying: '',
    optionType: '',
    strike: '',
    expiration: '',
    tagIds: [],
  };
}

export function tradeToForm(
  trade: {
    symbol: string;
    instrument: Instrument;
    side: Side;
    quantityMilli: number;
    entryPriceCents: number;
    exitPriceCents: number | null;
    stopPriceCents: number | null;
    targetPriceCents: number | null;
    feesCents: number;
    openedAt: string;
    closedAt: string | null;
    notes: string;
    screenshotPath: string | null;
    underlying: string | null;
    optionType: OptionType | null;
    strikeCents: number | null;
    expiration: string | null;
  },
  tagIds: readonly string[],
): TradeFormValues {
  return {
    symbol: trade.symbol,
    instrument: trade.instrument,
    side: trade.side,
    quantity: formatQuantityInput(trade.quantityMilli),
    entryPrice: formatPriceInput(trade.entryPriceCents),
    openedAt: trade.openedAt,
    exitPrice: trade.exitPriceCents == null ? '' : formatPriceInput(trade.exitPriceCents),
    closedAt: closeRecordedAtEntry(trade.openedAt, trade.closedAt) ? '' : (trade.closedAt ?? ''),
    fees: trade.feesCents === 0 ? '' : formatPriceInput(trade.feesCents),
    stopPrice: trade.stopPriceCents == null ? '' : formatPriceInput(trade.stopPriceCents),
    targetPrice: trade.targetPriceCents == null ? '' : formatPriceInput(trade.targetPriceCents),
    notes: trade.notes,
    screenshotPath: trade.screenshotPath ?? '',
    underlying: trade.underlying ?? '',
    optionType: trade.optionType ?? '',
    strike: trade.strikeCents == null ? '' : formatPriceInput(trade.strikeCents),
    expiration: trade.expiration ?? '',
    tagIds: [...tagIds],
  };
}

export function formatTimestamp(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date');
  }
  const pad = (value: number) => String(Math.trunc(Math.abs(value))).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absolute = Math.abs(offsetMinutes);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

export function formatDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function calendarDayFromTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return formatDay(date);
}

/**
 * Moves the entry date. An exit time on that same calendar day moves with it
 * and keeps its clock. An exit on another day stays put.
 */
export function withTradeDate(
  values: { openedAt: string; closedAt: string },
  day: string,
): { openedAt: string; closedAt: string } {
  const openedAt = withCalendarDay(values.openedAt, day);
  if (values.closedAt.trim().length === 0) {
    return { openedAt, closedAt: values.closedAt };
  }
  if (calendarDayFromTimestamp(values.closedAt) !== calendarDayFromTimestamp(values.openedAt)) {
    return { openedAt, closedAt: values.closedAt };
  }
  return { openedAt, closedAt: withCalendarDay(values.closedAt, day) };
}

export function withCalendarDay(iso: string, day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) {
    return iso;
  }
  const base = new Date(iso);
  const time = Number.isNaN(base.getTime()) ? new Date() : base;
  const next = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    time.getHours(),
    time.getMinutes(),
    time.getSeconds(),
    0,
  );
  return formatTimestamp(next);
}

export function moreDetailsHasError(errors: TradeFormErrors): boolean {
  return MORE_DETAIL_FIELDS.some((field) => {
    const message = errors[field];
    return message != null && message.length > 0;
  });
}

export function plainTradeError(error: unknown): TradeErrorCopy {
  const detail = errorDetail(error);
  if (/not found/i.test(detail)) {
    return { message: 'This trade is not in the journal.', detail };
  }
  return { message: 'This trade could not be saved.', detail };
}

function errorDetail(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message.length > 0) {
      return message;
    }
  }
  return 'Unknown error';
}

export function toDatetimeLocalValue(iso: string): string {
  if (iso.trim().length === 0) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function validateTradeForm(values: TradeFormValues): TradeFormResult {
  const errors: TradeFormErrors = {};
  const symbol = normalizeTicker(values.symbol);
  const symbolMessage = tickerMessage(symbol, 'ticker');
  if (symbolMessage) {
    errors.symbol = symbolMessage;
  }
  if (!isInstrument(values.instrument)) {
    errors.instrument = 'Choose an asset type';
  }
  if (values.side !== 'long' && values.side !== 'short') {
    errors.side = 'Choose long or short';
  }

  const quantity = parsePlainQuantity(values.quantity);
  if (!quantity.ok) {
    errors.quantity = quantity.error;
  }
  const entryPrice = parsePlainMoney('Entry price', values.entryPrice, true);
  if (!entryPrice.ok) {
    errors.entryPrice = entryPrice.error;
  }
  const openedAt = parseFormTimestamp('Date', values.openedAt, true);
  if (!openedAt.ok) {
    errors.openedAt = openedAt.error;
  }
  const exitPrice = parsePlainMoney('Exit price', values.exitPrice, false);
  if (!exitPrice.ok) {
    errors.exitPrice = exitPrice.error;
  }
  const closedSource =
    exitPrice.ok &&
    exitPrice.value != null &&
    values.closedAt.trim().length === 0 &&
    openedAt.ok &&
    openedAt.value != null
      ? openedAt.value
      : values.closedAt;
  const closedAt = parseFormTimestamp('Exit time', closedSource, false);
  if (!closedAt.ok) {
    errors.closedAt = closedAt.error;
  }
  if (exitPrice.ok && closedAt.ok && exitPrice.value == null && closedAt.value != null) {
    errors.exitPrice = 'Add an exit price, or clear the exit time to leave the trade open.';
  }
  if (
    openedAt.ok &&
    closedAt.ok &&
    openedAt.value != null &&
    closedAt.value != null &&
    Date.parse(closedAt.value) < Date.parse(openedAt.value)
  ) {
    errors.closedAt = 'Exit time is before the entry.';
  }

  const fees = parsePlainMoney('Fees', values.fees, false);
  if (!fees.ok) {
    errors.fees = fees.error;
  }
  const stopPrice = parsePlainMoney('Stop price', values.stopPrice, false);
  if (!stopPrice.ok) {
    errors.stopPrice = stopPrice.error;
  }
  const targetPrice = parsePlainMoney('Target', values.targetPrice, false);
  if (!targetPrice.ok) {
    errors.targetPrice = targetPrice.error;
  }

  const notes = values.notes.trim();
  if (notes.length > 8000) {
    errors.notes = 'Notes must be 8000 characters or fewer';
  }

  let screenshotPath: string | null = null;
  try {
    screenshotPath = parseScreenshotPath(values.screenshotPath);
  } catch (error) {
    errors.screenshotPath = error instanceof Error ? error.message : 'Screenshot must be stored on this device';
  }

  const option = readOption(values, errors);
  const tagIds = [...new Set(values.tagIds)];
  if (tagIds.some((id) => id.trim().length === 0)) {
    errors.form = 'A tag selection is invalid';
  }

  if (
    !isInstrument(values.instrument) ||
    (values.side !== 'long' && values.side !== 'short') ||
    !quantity.ok ||
    !entryPrice.ok ||
    !openedAt.ok ||
    !exitPrice.ok ||
    !closedAt.ok ||
    !fees.ok ||
    !stopPrice.ok ||
    !targetPrice.ok ||
    option == null ||
    errors.screenshotPath != null ||
    errors.notes != null ||
    errors.symbol != null ||
    errors.form != null ||
    errors.closedAt != null ||
    errors.exitPrice != null ||
    entryPrice.value == null ||
    openedAt.value == null ||
    exitPrice.value != null !== (closedAt.value != null)
  ) {
    return { ok: false, errors };
  }

  const draft: NewTrade = {
    symbol,
    side: values.side,
    instrument: values.instrument,
    status: exitPrice.value == null ? 'open' : 'closed',
    quantity: quantity.value,
    multiplier: multiplierForInstrument(values.instrument),
    entryPriceCents: entryPrice.value,
    exitPriceCents: exitPrice.value,
    stopPriceCents: stopPrice.value,
    targetPriceCents: targetPrice.value,
    feesCents: fees.value ?? 0,
    openedAt: openedAt.value,
    closedAt: closedAt.value,
    notes,
    screenshotPath,
    underlying: option.underlying,
    optionType: option.optionType,
    strikeCents: option.strikeCents,
    expiration: option.expiration,
  };

  try {
    const parsed = parseTradeInput(draft);
    return {
      ok: true,
      value: {
        trade: {
          symbol: parsed.symbol,
          side: parsed.side,
          instrument: parsed.instrument,
          status: parsed.status,
          quantity: milliToQuantity(parsed.quantityMilli),
          multiplier: parsed.multiplier,
          entryPriceCents: parsed.entryPriceCents,
          exitPriceCents: parsed.exitPriceCents,
          stopPriceCents: parsed.stopPriceCents,
          targetPriceCents: parsed.targetPriceCents,
          feesCents: parsed.feesCents,
          openedAt: parsed.openedAt,
          closedAt: parsed.closedAt,
          notes: parsed.notes,
          screenshotPath: parsed.screenshotPath,
          underlying: parsed.underlying,
          optionType: parsed.optionType,
          strikeCents: parsed.strikeCents,
          expiration: parsed.expiration,
        },
        tagIds,
      },
    };
  } catch (error) {
    const copy = plainTradeError(error);
    return {
      ok: false,
      errors: {
        ...errors,
        form: copy.message,
        formDetail: copy.detail,
      },
    };
  }
}

function readOption(
  values: TradeFormValues,
  errors: TradeFormErrors,
): {
  underlying: string | null;
  optionType: OptionType | null;
  strikeCents: number | null;
  expiration: string | null;
} | null {
  if (values.instrument !== 'option') {
    return { underlying: null, optionType: null, strikeCents: null, expiration: null };
  }
  const underlying = normalizeTicker(values.underlying);
  const underlyingMessage = tickerMessage(underlying, 'underlying');
  if (underlyingMessage) {
    errors.underlying = underlyingMessage;
  }
  if (values.optionType !== 'call' && values.optionType !== 'put') {
    errors.optionType = 'Choose call or put';
  }
  const strike = parsePlainMoney('Strike', values.strike, true);
  if (!strike.ok) {
    errors.strike = strike.error;
  }
  const expiration = values.expiration.trim();
  if (!isCalendarDay(expiration)) {
    errors.expiration = 'Expiration must be a real YYYY-MM-DD date';
  }
  if (
    underlyingMessage != null ||
    (values.optionType !== 'call' && values.optionType !== 'put') ||
    !strike.ok ||
    !isCalendarDay(expiration)
  ) {
    return null;
  }
  return {
    underlying,
    optionType: values.optionType,
    strikeCents: strike.value,
    expiration,
  };
}

export function parsePlainQuantity(raw: string): Read<number> {
  const trimmed = raw.trim();
  if (!/^(?:\d+|\d*\.\d{1,3})$/.test(trimmed) || !(Number(trimmed) > 0)) {
    return {
      ok: false,
      error: 'Quantity must be greater than zero with at most 3 decimal places',
    };
  }
  return { ok: true, value: Number(trimmed) };
}

export function parsePlainMoney(label: string, raw: string, required: boolean): Read<number | null> {
  const trimmed = raw.trim().replace(/^\$/, '');
  if (trimmed.length === 0) {
    return required ? { ok: false, error: `${label} is required` } : { ok: true, value: null };
  }
  if (!/^(?:\d+|\d*\.\d{1,2})$/.test(trimmed)) {
    return { ok: false, error: `${label} must be a dollar amount with at most 2 decimal places` };
  }
  const [wholePart, fraction = ''] = trimmed.split('.');
  const whole = wholePart == null || wholePart.length === 0 ? '0' : wholePart;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) {
    return { ok: false, error: `${label} is too large` };
  }
  return { ok: true, value: cents };
}

export function parseFormTimestamp(label: string, raw: string, required: boolean): Read<string | null> {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return required ? { ok: false, error: `${label} is required` } : { ok: true, value: null };
  }
  if (!ISO_TIMESTAMP.test(trimmed) || !Number.isFinite(Date.parse(trimmed))) {
    return { ok: false, error: `${label} must include a timezone` };
  }
  return { ok: true, value: trimmed };
}

function closeRecordedAtEntry(openedAt: string, closedAt: string | null): boolean {
  if (closedAt == null || closedAt.length === 0) {
    return true;
  }
  if (closedAt === openedAt) {
    return true;
  }
  const opened = Date.parse(openedAt);
  const closed = Date.parse(closedAt);
  return Number.isFinite(opened) && opened === closed;
}

function isInstrument(value: string): value is Instrument {
  switch (value) {
    case 'stock':
    case 'option':
    case 'crypto':
    case 'other':
      return true;
    default:
      return false;
  }
}

export function isCalendarDay(value: string): boolean {
  const match = DAY.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
