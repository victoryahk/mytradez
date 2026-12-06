import type { Instrument, OptionType, Side, TradeStatus } from '../model';
import { quantityToMilli } from './quantity';
import type { NewRule, NewTrade } from './types';

export type ParsedTrade = {
  symbol: string;
  side: Side;
  instrument: Instrument;
  status: TradeStatus;
  quantityMilli: number;
  multiplier: number;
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
};

export const TAG_COLORS = ['#6B8F71', '#D6A15E', '#7A9EBF', '#C4786A', '#9A84B5', '#C4B56A'] as const;

export const DEFAULT_TAG_COLOR = TAG_COLORS[0];

const HEX_COLOR = /^#[0-9A-F]{6}$/;

/** Letters, digits, dot, dash, or slash. First character is a letter or digit. */
const TICKER = /^[A-Z0-9][A-Z0-9./-]{0,9}$/;
/** Symbols saved before the 10-character limit: 1 to 16 letters, digits, dots, or hyphens. */
const LEGACY_TICKER = /^[A-Z0-9][A-Z0-9.-]{0,15}$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export type TickerNoun = 'ticker' | 'underlying';

export function normalizeTicker(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, '-')
    .replace(/\s+/g, '')
    .replace(/^\$+/, '')
    .toUpperCase();
}

export function tickerMessage(normalized: string, noun: TickerNoun, legacy = false): string | null {
  if (normalized.length === 0) {
    switch (noun) {
      case 'ticker':
        return 'Enter a ticker.';
      case 'underlying':
        return 'Enter an underlying ticker.';
      default: {
        const unexpected: never = noun;
        return unexpected;
      }
    }
  }
  if (!acceptsTicker(normalized, legacy)) {
    switch (noun) {
      case 'ticker':
        return legacy
          ? 'Use 1 to 16 letters, digits, dots, or hyphens.'
          : 'Use 1 to 10 letters, numbers, dots, dashes, or slashes.';
      case 'underlying':
        return legacy
          ? 'Use 1 to 16 letters, digits, dots, or hyphens for the underlying.'
          : 'Use 1 to 10 letters, numbers, dots, dashes, or slashes for the underlying.';
      default: {
        const unexpected: never = noun;
        return unexpected;
      }
    }
  }
  return null;
}

export type TradeParseOptions = {
  /** Import still accepts symbols saved under the old 1-to-16 rule. */
  legacyTicker?: boolean;
};

export function parseTradeInput(input: NewTrade, options: TradeParseOptions = {}): ParsedTrade {
  const legacyTicker = options.legacyTicker === true;
  if (typeof input.symbol !== 'string') {
    throw new Error('Symbol must be text');
  }
  const symbol = normalizeTicker(input.symbol);
  const symbolMessage = tickerMessage(symbol, 'ticker', legacyTicker);
  if (symbolMessage) {
    throw new Error(symbolMessage);
  }
  const side = parseSide(input.side);
  const instrument = parseInstrument(input.instrument);
  const status = parseStatus(input.status);
  const quantityMilli = quantityToMilli(input.quantity);
  assertCents('Entry price', input.entryPriceCents);
  assertCents('Fees', input.feesCents);
  const stopPriceCents = parseOptionalCents('Stop price', input.stopPriceCents);
  const targetPriceCents = parseOptionalCents('Target', input.targetPriceCents);
  const screenshotPath = parseScreenshotPath(input.screenshotPath);
  if (typeof input.notes !== 'string') {
    throw new Error('Notes must be text');
  }
  const notes = input.notes.trim();
  if (notes.length > 8000) {
    throw new Error('Notes must be 8000 characters or fewer');
  }
  const openedAt = parseTimestamp('Open time', input.openedAt);
  const { exitPriceCents, closedAt } = parseLifecycle(status, input);
  if (closedAt != null && Date.parse(closedAt) < Date.parse(openedAt)) {
    throw new Error('Close time cannot be before open time');
  }
  const option = parseOptionFields(instrument, input, legacyTicker);
  const multiplier = multiplierFor(instrument, input.multiplier);
  return {
    symbol,
    side,
    instrument,
    status,
    quantityMilli,
    multiplier,
    entryPriceCents: input.entryPriceCents,
    exitPriceCents,
    stopPriceCents,
    targetPriceCents,
    feesCents: input.feesCents,
    openedAt,
    closedAt,
    notes,
    screenshotPath,
    underlying: option.underlying,
    optionType: option.optionType,
    strikeCents: option.strikeCents,
    expiration: option.expiration,
  };
}

export function multiplierForInstrument(instrument: Instrument): number {
  switch (instrument) {
    case 'stock':
    case 'crypto':
    case 'other':
      return 1;
    case 'option':
      return 100;
    default: {
      const unexpected: never = instrument;
      throw new Error(`Unknown instrument: ${String(unexpected)}`);
    }
  }
}

export function parseTagColor(color: string): string {
  if (typeof color !== 'string') {
    throw new Error('Tag color must be a hex color');
  }
  const normalized = color.trim().toUpperCase();
  if (!HEX_COLOR.test(normalized)) {
    throw new Error('Tag color must be a hex color like #6B8F71');
  }
  return normalized;
}

export function parseScreenshotPath(value: string | null): string | null {
  if (value == null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error('Screenshot must be a local path');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > 2048) {
    throw new Error('Screenshot path is too long');
  }
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed)?.[1]?.toLowerCase();
  if (scheme != null && scheme !== 'file' && scheme !== 'content' && scheme !== 'blob') {
    throw new Error('Screenshot must be stored on this device');
  }
  return trimmed;
}

export function parseTagName(name: string): string {
  if (typeof name !== 'string') {
    throw new Error('Tag name must be text');
  }
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > 40) {
    throw new Error('Tag name must be between 1 and 40 characters');
  }
  return trimmed;
}

export function parseRuleInput(input: NewRule): NewRule {
  if (typeof input.name !== 'string') {
    throw new Error('Rule name must be text');
  }
  const name = input.name.trim();
  if (name.length === 0 || name.length > 80) {
    throw new Error('Rule name must be between 1 and 80 characters');
  }
  if (typeof input.description !== 'string') {
    throw new Error('Rule description must be text');
  }
  const description = input.description.trim();
  if (description.length > 2000) {
    throw new Error('Rule description must be 2000 characters or fewer');
  }
  if (typeof input.active !== 'boolean') {
    throw new Error('Rule active must be true or false');
  }
  return { name, description, active: input.active };
}

function parseLifecycle(
  status: TradeStatus,
  input: NewTrade,
): { exitPriceCents: number | null; closedAt: string | null } {
  switch (status) {
    case 'open':
      if (input.exitPriceCents != null || input.closedAt != null) {
        throw new Error('Open trades cannot have an exit price or a close time');
      }
      return { exitPriceCents: null, closedAt: null };
    case 'closed':
      if (input.exitPriceCents == null || input.closedAt == null) {
        throw new Error('Closed trades require an exit price and a close time');
      }
      return {
        exitPriceCents: assertCents('Exit price', input.exitPriceCents),
        closedAt: parseTimestamp('Close time', input.closedAt),
      };
    default: {
      const unexpected: never = status;
      throw new Error(`Unknown status: ${String(unexpected)}`);
    }
  }
}

function acceptsTicker(normalized: string, legacy: boolean): boolean {
  if (TICKER.test(normalized)) {
    return true;
  }
  return legacy && LEGACY_TICKER.test(normalized);
}

function parseOptionFields(
  instrument: Instrument,
  input: NewTrade,
  legacyTicker: boolean,
): {
  underlying: string | null;
  optionType: OptionType | null;
  strikeCents: number | null;
  expiration: string | null;
} {
  switch (instrument) {
    case 'stock':
    case 'crypto':
    case 'other':
      if (
        input.optionType != null ||
        input.strikeCents != null ||
        input.expiration != null ||
        input.underlying != null
      ) {
        throw new Error(`${instrumentLabel(instrument)} trades cannot include option fields`);
      }
      return { underlying: null, optionType: null, strikeCents: null, expiration: null };
    case 'option':
      if (
        input.optionType == null ||
        input.strikeCents == null ||
        input.expiration == null ||
        input.underlying == null
      ) {
        throw new Error('Option trades require underlying, option type, strike, and expiration');
      }
      return {
        underlying: parseUnderlying(input.underlying, legacyTicker),
        optionType: parseOptionType(input.optionType),
        strikeCents: assertCents('Strike', input.strikeCents),
        expiration: parseDay(input.expiration),
      };
    default: {
      const unexpected: never = instrument;
      throw new Error(`Unknown instrument: ${String(unexpected)}`);
    }
  }
}

function instrumentLabel(instrument: Instrument): string {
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

function parseUnderlying(value: string, legacyTicker: boolean): string {
  if (typeof value !== 'string') {
    throw new Error('Underlying must be text');
  }
  const underlying = normalizeTicker(value);
  const message = tickerMessage(underlying, 'underlying', legacyTicker);
  if (message) {
    throw new Error(message);
  }
  return underlying;
}

function parseSide(value: Side): Side {
  switch (value) {
    case 'long':
    case 'short':
      return value;
    default: {
      const unexpected: never = value;
      throw new Error(`Unknown side: ${String(unexpected)}`);
    }
  }
}

function parseInstrument(value: Instrument): Instrument {
  switch (value) {
    case 'stock':
    case 'option':
    case 'crypto':
    case 'other':
      return value;
    default: {
      const unexpected: never = value;
      throw new Error(`Unknown instrument: ${String(unexpected)}`);
    }
  }
}

function parseStatus(value: TradeStatus): TradeStatus {
  switch (value) {
    case 'open':
    case 'closed':
      return value;
    default: {
      const unexpected: never = value;
      throw new Error(`Unknown status: ${String(unexpected)}`);
    }
  }
}

function parseOptionType(value: OptionType): OptionType {
  switch (value) {
    case 'call':
    case 'put':
      return value;
    default: {
      const unexpected: never = value;
      throw new Error(`Unknown option type: ${String(unexpected)}`);
    }
  }
}

function assertCents(name: string, value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer number of cents`);
  }
  return value;
}

function parseOptionalCents(name: string, value: number | null): number | null {
  if (value == null) {
    return null;
  }
  return assertCents(name, value);
}

function multiplierFor(instrument: Instrument, multiplier: number): number {
  if (!Number.isSafeInteger(multiplier) || multiplier < 1) {
    throw new Error('Multiplier must be a positive integer');
  }
  const required = multiplierForInstrument(instrument);
  if (multiplier !== required) {
    throw new Error(`${instrumentLabel(instrument)} trades use a multiplier of ${required}`);
  }
  return required;
}

function parseTimestamp(name: string, value: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${name} must be a valid date`);
  }
  const trimmed = value.trim();
  const parsed = Date.parse(trimmed);
  if (trimmed.length === 0 || !Number.isFinite(parsed)) {
    throw new Error(`${name} must be a valid date`);
  }
  return new Date(parsed).toISOString();
}

function parseDay(value: string): string {
  if (typeof value !== 'string' || !isCalendarDay(value)) {
    throw new Error('Expiration must be a real YYYY-MM-DD date');
  }
  return value;
}

function isCalendarDay(value: string): boolean {
  const match = DAY.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}
