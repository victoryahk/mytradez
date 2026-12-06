import { parseTradeDate } from '../backup/botTrades';
import { parseTagName, tickerMessage } from '../db/validate';
import type { Side } from '../model';
import { formatPriceInput } from './format';
import { emptyTradeForm, normalizeTicker, parsePlainMoney, parsePlainQuantity, type TradeFormValues } from './form';

export type TradeLinkQuery = {
  ticker?: string;
  side?: string;
  qty?: string;
  entry?: string;
  date?: string;
  exit?: string;
  tags?: string;
};

const NEW_TRADE_PATH = 'trade/new';

export function parseTradeLink(url: string): TradeLinkQuery | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'mytradez:') {
    return null;
  }
  const route = `${parsed.hostname}${parsed.pathname}`.replace(/^\/+/, '').replace(/\/+$/, '');
  if (route !== NEW_TRADE_PATH) {
    return null;
  }
  return {
    ticker: parsed.searchParams.get('ticker') ?? undefined,
    side: parsed.searchParams.get('side') ?? undefined,
    qty: parsed.searchParams.get('qty') ?? undefined,
    entry: parsed.searchParams.get('entry') ?? undefined,
    date: parsed.searchParams.get('date') ?? undefined,
    exit: parsed.searchParams.get('exit') ?? undefined,
    tags: tagsParam(parsed.searchParams.getAll('tags')),
  };
}

export function tradeLinkQueryFromParams(params: {
  ticker?: string | string[];
  side?: string | string[];
  qty?: string | string[];
  entry?: string | string[];
  date?: string | string[];
  exit?: string | string[];
  tags?: string | string[];
}): TradeLinkQuery {
  return {
    ticker: firstParam(params.ticker),
    side: firstParam(params.side),
    qty: firstParam(params.qty),
    entry: firstParam(params.entry),
    date: firstParam(params.date),
    exit: firstParam(params.exit),
    tags: tagsParam(params.tags == null ? [] : Array.isArray(params.tags) ? params.tags : [params.tags]),
  };
}

export function tradeLinkKey(query: TradeLinkQuery | undefined): string {
  if (!query) {
    return 'new';
  }
  const parts = [query.ticker, query.side, query.qty, query.entry, query.date, query.exit, query.tags];
  if (parts.every((part) => part == null || part.length === 0)) {
    return 'new';
  }
  return parts.map((part) => part ?? '').join('\n');
}

/**
 * Fills a new-trade form from a link. Invalid fields stay at the screen defaults.
 * This does not write a trade.
 */
export function prefillTradeLink(
  query: TradeLinkQuery | undefined,
  tags: readonly { id: string; name: string }[],
  now = new Date(),
): TradeFormValues {
  const values = emptyTradeForm(now);
  if (!query) {
    return values;
  }
  const ticker = linkTicker(query.ticker);
  if (ticker) {
    values.symbol = ticker;
  }
  const side = linkSide(query.side);
  if (side) {
    values.side = side;
  }
  const quantity = linkQuantity(query.qty);
  if (quantity) {
    values.quantity = quantity;
  }
  const entry = linkPrice('Entry price', query.entry);
  if (entry) {
    values.entryPrice = entry;
  }
  const openedAt = linkDate(query.date);
  if (openedAt) {
    values.openedAt = openedAt;
  }
  const exit = linkPrice('Exit price', query.exit);
  if (exit) {
    values.exitPrice = exit;
  }
  values.tagIds = linkTagIds(query.tags, tags);
  return values;
}

function linkTicker(value: string | undefined): string | null {
  if (value == null || value.trim().length === 0) {
    return null;
  }
  const symbol = normalizeTicker(value);
  if (tickerMessage(symbol, 'ticker')) {
    return null;
  }
  return symbol;
}

function linkSide(value: string | undefined): Side | null {
  if (value == null) {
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

function linkQuantity(value: string | undefined): string | null {
  if (value == null || value.trim().length === 0) {
    return null;
  }
  if (!parsePlainQuantity(value).ok) {
    return null;
  }
  return value.trim();
}

function linkPrice(label: string, value: string | undefined): string | null {
  if (value == null || value.trim().length === 0) {
    return null;
  }
  const parsed = parsePlainMoney(label, value, true);
  if (!parsed.ok || parsed.value == null) {
    return null;
  }
  return formatPriceInput(parsed.value);
}

function linkDate(value: string | undefined): string | null {
  if (value == null || value.trim().length === 0) {
    return null;
  }
  const parsed = parseTradeDate('Entry date', value);
  if (!parsed.ok) {
    return null;
  }
  return parsed.iso;
}

function linkTagIds(value: string | undefined, tags: readonly { id: string; name: string }[]): string[] {
  if (value == null || value.trim().length === 0) {
    return [];
  }
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const part of value.split(',')) {
    if (part.trim().length === 0) {
      continue;
    }
    let name: string;
    try {
      name = parseTagName(part);
    } catch {
      continue;
    }
    const tag = tags.find((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (!tag || seen.has(tag.id)) {
      continue;
    }
    seen.add(tag.id);
    ids.push(tag.id);
  }
  return ids;
}

function tagsParam(values: readonly string[]): string | undefined {
  if (values.length === 0) {
    return undefined;
  }
  return values.join(',');
}

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}
