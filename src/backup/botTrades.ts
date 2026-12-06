import type { NewTrade } from '../db/types';
import { parseTagName, parseTradeInput } from '../db/validate';
import type { Side } from '../model';
import {
  formatTimestamp,
  isCalendarDay,
  parseFormTimestamp,
  parsePlainMoney,
  parsePlainQuantity,
} from '../trades/form';
import { PORTABLE_SCHEMA } from './portable';

export const BOT_TRADES_SCHEMA = 'mytradez.trades.v1';

const DATE_MESSAGE = 'must be a YYYY-MM-DD date or a timestamp with a timezone';
const FNV_PRIME = 0x100000001b3n;
const FNV_MASK = 0xffffffffffffffffn;

export type BotTradeDraft = {
  id: string;
  symbol: string;
  side: Side;
  quantity: number;
  entryPriceCents: number;
  openedAt: string;
  exitPriceCents: number | null;
  closedAt: string | null;
  notes: string;
  tags: string[];
};

export type BotTradeIssue = {
  index: number;
  reason: string;
};

export type BotTradeSkip = {
  index: number;
  id: string;
};

export type ParsedBotTrades = {
  trades: { index: number; trade: BotTradeDraft }[];
  duplicates: BotTradeSkip[];
  rejected: BotTradeIssue[];
};

export type BotImportPlan = {
  add: BotTradeDraft[];
  skipped: BotTradeSkip[];
  rejected: BotTradeIssue[];
};

export type BotImportCopy = {
  title: string;
  body: string;
  confirmLabel: string;
  canConfirm: boolean;
};

type RowRead = { ok: true; trade: BotTradeDraft } | { ok: false; reason: string };

export function parseBotTrades(text: string): ParsedBotTrades {
  const record = asRecord(parseJson(tradeListJson(text)));
  if (record == null) {
    throw new Error('The trade list could not be read');
  }
  if (record.schema !== BOT_TRADES_SCHEMA && record.schema !== PORTABLE_SCHEMA) {
    if (record.schemaVersion === 1 && Array.isArray(record.trades) && Array.isArray(record.tags)) {
      throw new Error('This is a full journal backup. Use Import backup to replace the journal.');
    }
    throw new Error('This file is not a mytradez.trades.v1 trade list or a mytradez.portable.v1 journal');
  }
  if (!Array.isArray(record.trades)) {
    throw new Error('Trades could not be read');
  }

  const trades: ParsedBotTrades['trades'] = [];
  const duplicates: BotTradeSkip[] = [];
  const rejected: BotTradeIssue[] = [];
  const seen = new Set<string>();
  for (let offset = 0; offset < record.trades.length; offset += 1) {
    const index = offset + 1;
    const read = readTrade(record.trades[offset]);
    if (!read.ok) {
      rejected.push({ index, reason: read.reason });
      continue;
    }
    if (seen.has(read.trade.id)) {
      duplicates.push({ index, id: read.trade.id });
      continue;
    }
    seen.add(read.trade.id);
    trades.push({ index, trade: read.trade });
  }
  return { trades, duplicates, rejected };
}

export function planBotImport(parsed: ParsedBotTrades, existingIds: ReadonlySet<string>): BotImportPlan {
  const add: BotTradeDraft[] = [];
  const skipped: BotTradeSkip[] = [...parsed.duplicates];
  for (const row of parsed.trades) {
    if (existingIds.has(row.trade.id)) {
      skipped.push({ index: row.index, id: row.trade.id });
    } else {
      add.push(row.trade);
    }
  }
  skipped.sort((left, right) => left.index - right.index);
  return { add, skipped, rejected: parsed.rejected };
}

export function describeBotImport(plan: BotImportPlan): BotImportCopy {
  const adding = plan.add.length;
  return {
    title: adding === 0 ? 'No trades to add' : adding === 1 ? 'Add this trade?' : 'Add these trades?',
    body: importBody(adding, 'will be added', plan.skipped.length, 'will be skipped', plan.rejected),
    confirmLabel: adding === 1 ? 'Add trade' : 'Add trades',
    canConfirm: adding > 0,
  };
}

export function describeBotImportResult(
  added: number,
  skipped: number,
  rejected: readonly BotTradeIssue[],
): string {
  return importBody(added, 'added', skipped, 'skipped', rejected);
}

export function toNewTrade(trade: BotTradeDraft): NewTrade {
  return {
    symbol: trade.symbol,
    side: trade.side,
    instrument: 'stock',
    status: trade.exitPriceCents == null ? 'open' : 'closed',
    quantity: trade.quantity,
    multiplier: 1,
    entryPriceCents: trade.entryPriceCents,
    exitPriceCents: trade.exitPriceCents,
    stopPriceCents: null,
    targetPriceCents: null,
    feesCents: 0,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt,
    notes: trade.notes,
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
  };
}

function readTrade(value: unknown): RowRead {
  const record = asRecord(value);
  if (record == null) {
    return { ok: false, reason: 'This row could not be read' };
  }
  const givenId = readGivenId(record.id);
  if (!givenId.ok) {
    return { ok: false, reason: givenId.reason };
  }
  if (typeof record.ticker !== 'string') {
    return { ok: false, reason: 'Enter a ticker.' };
  }
  const side = readSide(record.side);
  if (side == null) {
    return { ok: false, reason: 'Choose long or short' };
  }
  const quantity = readQuantity(record.qty);
  if (!quantity.ok) {
    return { ok: false, reason: quantity.error };
  }
  const entryPrice = readRequiredMoney('Entry price', record.entryPrice);
  if (!entryPrice.ok) {
    return { ok: false, reason: entryPrice.error };
  }
  const entry = parseTradeDate('Entry date', record.entryDate);
  if (!entry.ok) {
    return { ok: false, reason: entry.error };
  }
  const exitPrice = readOptionalMoney('Exit price', record.exitPrice);
  if (!exitPrice.ok) {
    return { ok: false, reason: exitPrice.error };
  }
  const exitDate = readExitDate(record.exitDate, exitPrice.value, entry);
  if (!exitDate.ok) {
    return { ok: false, reason: exitDate.error };
  }
  const tags = readTags(record.tags);
  if (!tags.ok) {
    return { ok: false, reason: tags.reason };
  }
  if (record.notes != null && typeof record.notes !== 'string') {
    return { ok: false, reason: 'Notes must be text' };
  }

  const draft: NewTrade = {
    symbol: record.ticker,
    side,
    instrument: 'stock',
    status: exitPrice.value == null ? 'open' : 'closed',
    quantity: quantity.value,
    multiplier: 1,
    entryPriceCents: entryPrice.value,
    exitPriceCents: exitPrice.value,
    stopPriceCents: null,
    targetPriceCents: null,
    feesCents: 0,
    openedAt: entry.iso,
    closedAt: exitDate.iso,
    notes: typeof record.notes === 'string' ? record.notes : '',
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
  };

  try {
    const parsed = parseTradeInput(draft);
    const trade: BotTradeDraft = {
      id:
        givenId.id ??
        derivedTradeId(parsed, entry.identity, exitDate.identity, tags.tags),
      symbol: parsed.symbol,
      side: parsed.side,
      quantity: quantity.value,
      entryPriceCents: parsed.entryPriceCents,
      openedAt: parsed.openedAt,
      exitPriceCents: parsed.exitPriceCents,
      closedAt: parsed.closedAt,
      notes: parsed.notes,
      tags: tags.tags,
    };
    return { ok: true, trade };
  } catch (error) {
    return { ok: false, reason: errorText(error, 'This trade could not be read') };
  }
}

function readGivenId(value: unknown): { ok: true; id: string | null } | { ok: false; reason: string } {
  if (value == null) {
    return { ok: true, id: null };
  }
  if (typeof value !== 'string' || value.length === 0 || value.length > 80 || value.trim() !== value) {
    return { ok: false, reason: 'Id must be 1 to 80 characters with no surrounding space' };
  }
  return { ok: true, id: value };
}

function readSide(value: unknown): Side | null {
  if (typeof value !== 'string') {
    return null;
  }
  const side = value.trim().toLowerCase();
  switch (side) {
    case 'long':
    case 'short':
      return side;
    default:
      return null;
  }
}

function readQuantity(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (value == null) {
    return { ok: false, error: 'Quantity must be greater than zero with at most 3 decimal places' };
  }
  const text = decimalText(value);
  if (text == null) {
    return { ok: false, error: 'Quantity must be greater than zero with at most 3 decimal places' };
  }
  return parsePlainQuantity(text);
}

function readRequiredMoney(
  label: string,
  value: unknown,
): { ok: true; value: number } | { ok: false; error: string } {
  if (value == null) {
    return { ok: false, error: `${label} is required` };
  }
  const text = decimalText(value);
  if (text == null) {
    return { ok: false, error: `${label} could not be read` };
  }
  const parsed = parsePlainMoney(label, text, true);
  if (!parsed.ok) {
    return parsed;
  }
  if (parsed.value == null) {
    return { ok: false, error: `${label} is required` };
  }
  return { ok: true, value: parsed.value };
}

function readOptionalMoney(
  label: string,
  value: unknown,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (isBlank(value)) {
    return { ok: true, value: null };
  }
  const text = decimalText(value);
  if (text == null) {
    return { ok: false, error: `${label} could not be read` };
  }
  const parsed = parsePlainMoney(label, text, true);
  if (!parsed.ok) {
    return parsed;
  }
  if (parsed.value == null) {
    return { ok: false, error: `${label} could not be read` };
  }
  return { ok: true, value: parsed.value };
}

function readExitDate(
  value: unknown,
  exitPriceCents: number | null,
  entry: { iso: string; identity: string },
): { ok: true; iso: string | null; identity: string } | { ok: false; error: string } {
  if (isBlank(value)) {
    if (exitPriceCents == null) {
      return { ok: true, iso: null, identity: '' };
    }
    return { ok: true, iso: entry.iso, identity: `same:${entry.identity}` };
  }
  if (exitPriceCents == null) {
    return { ok: false, error: 'Add an exit price, or omit the exit date to leave the trade open.' };
  }
  const parsed = parseTradeDate('Exit date', value);
  if (!parsed.ok) {
    return parsed;
  }
  return { ok: true, iso: parsed.iso, identity: parsed.identity };
}

export function parseTradeDate(
  label: string,
  value: unknown,
): { ok: true; iso: string; identity: string } | { ok: false; error: string } {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: `${label} ${DATE_MESSAGE}` };
  }
  const trimmed = value.trim();
  if (isCalendarDay(trimmed)) {
    const [yearText, monthText, dayText] = trimmed.split('-');
    const iso = formatTimestamp(
      new Date(Number(yearText), Number(monthText) - 1, Number(dayText), 12, 0, 0, 0),
    );
    return { ok: true, iso, identity: `day:${trimmed}` };
  }
  const timestamp = parseFormTimestamp(label, trimmed, true);
  if (!timestamp.ok || timestamp.value == null) {
    return { ok: false, error: `${label} ${DATE_MESSAGE}` };
  }
  return { ok: true, iso: timestamp.value, identity: `time:${new Date(timestamp.value).toISOString()}` };
}

function readTags(value: unknown): { ok: true; tags: string[] } | { ok: false; reason: string } {
  if (value == null) {
    return { ok: true, tags: [] };
  }
  if (!Array.isArray(value)) {
    return { ok: false, reason: 'Tags must be a list of names' };
  }
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') {
      return { ok: false, reason: 'Tags must be a list of names' };
    }
    try {
      const name = parseTagName(item);
      const key = name.toLocaleLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      tags.push(name);
    } catch (error) {
      return { ok: false, reason: errorText(error, 'A tag could not be read') };
    }
  }
  return { ok: true, tags };
}

/**
 * Day-only dates stay in the id as calendar days, so the same file is the same
 * trade in any timezone. A timestamp id is the UTC instant.
 */
function derivedTradeId(
  parsed: ReturnType<typeof parseTradeInput>,
  entryIdentity: string,
  exitIdentity: string,
  tags: readonly string[],
): string {
  const canonical = [
    BOT_TRADES_SCHEMA,
    parsed.symbol,
    parsed.side,
    String(parsed.quantityMilli),
    String(parsed.entryPriceCents),
    entryIdentity,
    parsed.exitPriceCents == null ? '' : String(parsed.exitPriceCents),
    exitIdentity,
    parsed.notes,
    tags
      .map((tag) => tag.toLocaleLowerCase())
      .sort((left, right) => left.localeCompare(right))
      .join('\n'),
  ].join('\n');
  return `bot-${fnv1a64(canonical, 0xcbf29ce484222325n)}${fnv1a64(canonical, 0x6c62272e07bb0142n)}`;
}

function fnv1a64(value: string, offset: bigint): string {
  let hash = offset;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = (hash * FNV_PRIME) & FNV_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

function importBody(
  count: number,
  countVerb: string,
  skipped: number,
  skipVerb: string,
  rejected: readonly BotTradeIssue[],
): string {
  const lines = [`${counted(count, 'trade', 'trades')} ${countVerb}.`];
  if (skipped > 0) {
    lines.push(`${counted(skipped, 'duplicate', 'duplicates')} ${skipVerb}.`);
  }
  if (rejected.length === 0) {
    return lines.join(' ');
  }
  const reasons = rejected.map((row) => `Row ${row.index}: ${row.reason}`).join('\n');
  const label = rejected.length === 1 ? '1 row was rejected:' : `${rejected.length} rows were rejected:`;
  return `${lines.join(' ')}\n\n${label}\n${reasons}`;
}

function counted(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function decimalText(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === 'string') {
    return value;
  }
  return null;
}

function isBlank(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim().length === 0);
}

function tradeListJson(text: string): string {
  const stripped = stripBom(text).trim();
  if (stripped.startsWith('{')) {
    return stripped;
  }
  const start = stripped.indexOf('{');
  if (start === -1) {
    return stripped;
  }
  return stripped.slice(start);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The trade list is not valid JSON');
  }
}

function stripBom(text: string): string {
  if (text.charCodeAt(0) === 0xfeff) {
    return text.slice(1);
  }
  return text;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim().length > 0 ? error.message : fallback;
}
