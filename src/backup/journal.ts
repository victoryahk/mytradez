import { toCalcInput } from '../db/calcInput';
import { APP_LOCK_PREFERENCE_KEY } from '../db/preferences';
import { milliToQuantity } from '../db/quantity';
import type { Rule, Tag, Trade, TradeRuleCheck } from '../db/types';
import { parseRuleInput, parseTagColor, parseTagName, parseTradeInput } from '../db/validate';
import type { Instrument, OptionType, Side, TradeStatus } from '../model';
import { tradePnl } from '../calc/trade';
import { BOT_TRADES_SCHEMA } from './botTrades';

export const BACKUP_SCHEMA_VERSION = 1;

export type JournalRecords = {
  trades: Trade[];
  tags: Tag[];
  tradeTags: { tradeId: string; tagId: string }[];
  rules: Rule[];
  tradeRuleChecks: TradeRuleCheck[];
  preferences: { key: string; value: string }[];
};

export type JournalBackup = JournalRecords & {
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
};

const PREFERENCE_KEY = /^[\w.-]{1,64}$/;

export function serializeJournal(records: JournalRecords, exportedAt: string): string {
  return JSON.stringify({
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    ...records,
    preferences: withoutAppLock(records.preferences),
  });
}

export function parseJournalBackup(text: string): JournalBackup {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('The backup is not valid JSON');
  }
  const record = asRecord(value, 'Backup');
  if (record.schema === BOT_TRADES_SCHEMA) {
    throw new Error('This is a trade list. Use Import trades to add these trades.');
  }
  if (record.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error('This backup is from a different version of MyTradez');
  }
  const trades = asArray(record.trades, 'Trades').map(parseTradeRecord);
  const tags = asArray(record.tags, 'Tags').map(parseTagRecord);
  const rules = asArray(record.rules, 'Rules').map(parseRuleRecord);
  const tradeTags = asArray(record.tradeTags, 'Trade tags').map(parseTradeTag);
  const tradeRuleChecks = asArray(record.tradeRuleChecks, 'Rule checks').map(parseRuleCheck);
  const preferences = asArray(record.preferences, 'Preferences')
    .filter((item) => !isAppLockPreference(item))
    .map(parsePreference);
  assertUnique(trades.map((trade) => trade.id), 'A trade is repeated');
  assertUnique(tags.map((tag) => tag.id), 'A tag is repeated');
  assertUnique(
    tags.map((tag) => tag.name.toLocaleLowerCase()),
    'A tag name is repeated',
  );
  assertUnique(rules.map((rule) => rule.id), 'A rule is repeated');
  const tradeIds = new Set(trades.map((trade) => trade.id));
  const tagIds = new Set(tags.map((tag) => tag.id));
  const ruleIds = new Set(rules.map((rule) => rule.id));
  assertUnique(
    tradeTags.map((link) => `${link.tradeId}\0${link.tagId}`),
    'A trade tag is repeated',
  );
  for (const link of tradeTags) {
    if (!tradeIds.has(link.tradeId) || !tagIds.has(link.tagId)) {
      throw new Error('A trade tag does not match a trade and a tag');
    }
  }
  assertUnique(
    tradeRuleChecks.map((check) => `${check.tradeId}\0${check.ruleId}`),
    'A rule check is repeated',
  );
  for (const check of tradeRuleChecks) {
    if (!tradeIds.has(check.tradeId) || !ruleIds.has(check.ruleId)) {
      throw new Error('A rule check does not match a trade and a rule');
    }
  }
  assertUnique(
    preferences.map((item) => item.key),
    'A preference is repeated',
  );
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: isoTimestamp(record.exportedAt, 'Export time'),
    trades,
    tags,
    tradeTags,
    rules,
    tradeRuleChecks,
    preferences,
  };
}

export function tradesToCsv(trades: readonly Trade[], tagNames: ReadonlyMap<string, readonly string[]>): string {
  const lines = [
    'symbol,side,instrument,status,quantity,entry,exit,stop,target,fees,opened,closed,pnl,tags,notes',
  ];
  for (const trade of trades) {
    const result = tradePnl(toCalcInput(trade));
    const names = [...(tagNames.get(trade.id) ?? [])].sort((a, b) => a.localeCompare(b));
    lines.push(
      [
        trade.symbol,
        trade.side,
        trade.instrument,
        trade.status,
        csvQuantity(trade.quantityMilli),
        csvMoney(trade.entryPriceCents),
        trade.exitPriceCents == null ? '' : csvMoney(trade.exitPriceCents),
        trade.stopPriceCents == null ? '' : csvMoney(trade.stopPriceCents),
        trade.targetPriceCents == null ? '' : csvMoney(trade.targetPriceCents),
        csvMoney(trade.feesCents),
        trade.openedAt,
        trade.closedAt ?? '',
        result.pnlCents == null ? '' : csvSignedMoney(result.pnlCents),
        names.join(' | '),
        trade.notes,
      ]
        .map((value, index) => csvField(value, NUMERIC_CSV_COLUMNS.has(index)))
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

function parseTradeRecord(value: unknown): Trade {
  const record = asRecord(value, 'A trade');
  const quantityMilli = record.quantityMilli;
  if (typeof quantityMilli !== 'number' || !Number.isSafeInteger(quantityMilli) || quantityMilli <= 0) {
    throw new Error('Quantity must be a positive number of milli-units');
  }
  const parsed = parseTradeInput(
    {
    symbol: text(record.symbol, 'Ticker'),
    side: record.side as Side,
    instrument: record.instrument as Instrument,
    status: record.status as TradeStatus,
    quantity: milliToQuantity(quantityMilli),
    multiplier: typeof record.multiplier === 'number' ? record.multiplier : Number.NaN,
    entryPriceCents: requiredNumber(record.entryPriceCents, 'Entry price'),
    exitPriceCents: optionalNumber(record.exitPriceCents, 'Exit price'),
    stopPriceCents: optionalNumber(record.stopPriceCents, 'Stop price'),
    targetPriceCents: optionalNumber(record.targetPriceCents, 'Target'),
    feesCents: requiredNumber(record.feesCents, 'Fees'),
    openedAt: text(record.openedAt, 'Open time'),
    closedAt: optionalText(record.closedAt, 'Close time'),
    notes: text(record.notes, 'Notes'),
    screenshotPath: optionalText(record.screenshotPath, 'Screenshot'),
    underlying: optionalText(record.underlying, 'Underlying'),
    optionType: (record.optionType ?? null) as OptionType | null,
    strikeCents: optionalNumber(record.strikeCents, 'Strike'),
    expiration: optionalText(record.expiration, 'Expiration'),
    },
    { legacyTicker: true },
  );
  return {
    id: parseId(record.id, 'A trade'),
    ...parsed,
    createdAt: isoTimestamp(record.createdAt, 'Created time'),
    updatedAt: isoTimestamp(record.updatedAt, 'Updated time'),
  };
}

function parseTagRecord(value: unknown): Tag {
  const record = asRecord(value, 'A tag');
  if (typeof record.archived !== 'boolean') {
    throw new Error('Tag archived must be true or false');
  }
  return {
    id: parseId(record.id, 'A tag'),
    name: parseTagName(text(record.name, 'Tag name')),
    color: parseTagColor(text(record.color, 'Tag color')),
    archived: record.archived,
    createdAt: isoTimestamp(record.createdAt, 'Tag time'),
  };
}

function parseRuleRecord(value: unknown): Rule {
  const record = asRecord(value, 'A rule');
  const parsed = parseRuleInput({
    name: text(record.name, 'Rule name'),
    description: text(record.description, 'Rule description'),
    active: record.active as boolean,
  });
  if (typeof record.position !== 'number' || !Number.isSafeInteger(record.position) || record.position < 0) {
    throw new Error('Rule position must be a whole number');
  }
  return {
    id: parseId(record.id, 'A rule'),
    ...parsed,
    position: record.position,
    createdAt: isoTimestamp(record.createdAt, 'Rule time'),
    updatedAt: isoTimestamp(record.updatedAt, 'Rule time'),
  };
}

function parseTradeTag(value: unknown): { tradeId: string; tagId: string } {
  const record = asRecord(value, 'A trade tag');
  return { tradeId: parseId(record.tradeId, 'A trade tag'), tagId: parseId(record.tagId, 'A trade tag') };
}

function parseRuleCheck(value: unknown): TradeRuleCheck {
  const record = asRecord(value, 'A rule check');
  if (typeof record.followed !== 'boolean') {
    throw new Error('A rule check must say whether it was followed');
  }
  return {
    tradeId: parseId(record.tradeId, 'A rule check'),
    ruleId: parseId(record.ruleId, 'A rule check'),
    followed: record.followed,
  };
}

function isAppLockPreference(value: unknown): boolean {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) {
    return false;
  }
  return (value as { key?: unknown }).key === APP_LOCK_PREFERENCE_KEY;
}

function withoutAppLock<T extends { key: string }>(preferences: readonly T[]): T[] {
  return preferences.filter((item) => item.key !== APP_LOCK_PREFERENCE_KEY);
}

function parsePreference(value: unknown): { key: string; value: string } {
  const record = asRecord(value, 'A preference');
  const key = text(record.key, 'A preference');
  const preference = text(record.value, 'A preference');
  if (!PREFERENCE_KEY.test(key) || preference.length > 2000) {
    throw new Error('A preference could not be read');
  }
  if (key === 'theme' && preference !== 'dark' && preference !== 'light') {
    throw new Error('Theme must be dark or light');
  }
  return { key, value: preference };
}

function parseId(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 80 || value.trim() !== value) {
    throw new Error(`${label} is missing an id`);
  }
  return value;
}

function isoTimestamp(value: unknown, label: string): string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new Error(`${label} must be a valid date`);
  }
  return new Date(value).toISOString();
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) {
    throw new Error(`${label} could not be read`);
  }
  return value as Record<string, unknown>;
}

function asArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} could not be read`);
  }
  return value;
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${label} could not be read`);
  }
  return value;
}

function optionalText(value: unknown, label: string): string | null {
  if (value == null) {
    return null;
  }
  return text(value, label);
}

function requiredNumber(value: unknown, label: string): number {
  if (typeof value !== 'number') {
    throw new Error(`${label} could not be read`);
  }
  return value;
}

function optionalNumber(value: unknown, label: string): number | null {
  if (value == null) {
    return null;
  }
  return requiredNumber(value, label);
}

function assertUnique(values: readonly string[], message: string): void {
  if (new Set(values).size !== values.length) {
    throw new Error(message);
  }
}

function csvQuantity(quantityMilli: number): string {
  return String(quantityMilli / 1000);
}

function csvMoney(cents: number): string {
  return (cents / 100).toFixed(2);
}

function csvSignedMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}${csvMoney(Math.abs(cents))}`;
}

const NUMERIC_CSV_COLUMNS = new Set([4, 5, 6, 7, 8, 9, 12]);

function csvField(value: string, numeric: boolean): string {
  const cell = numeric ? value : guardFormula(value);
  if (/[",\n\r]/.test(cell)) {
    return `"${cell.replaceAll('"', '""')}"`;
  }
  return cell;
}

/** OWASP CSV injection: a text cell that starts with a formula character is forced to text. */
function guardFormula(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}
