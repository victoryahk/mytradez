import type { Rule, Tag, Trade } from '../db/types';
import type { Side } from '../model';
import type { JournalRecords } from './journal';

export const PORTABLE_SCHEMA = 'mytradez.portable.v1';

export const PORTABLE_FILENAME = 'mytradez.portable.v1.txt';

export const PORTABLE_HEADER = `MyTradez portable journal. Schema mytradez.portable.v1.
This file is the person's own trades, setup tags, and rules checklist from MyTradez on their device.
It is a record of what they logged. It is not advice and it has no signals.
The JSON object follows.`;

export type PortableTrade = {
  id: string;
  ticker: string;
  side: Side;
  qty: number;
  entryPrice: number;
  entryDate: string;
  exitPrice?: number;
  exitDate?: string;
  tags?: string[];
  notes?: string;
};

export type PortableTag = {
  name: string;
  color: string;
  archived: boolean;
};

export type PortableRule = {
  name: string;
  description: string;
  active: boolean;
};

export function serializePortable(records: JournalRecords): string {
  const tagNames = tagsByTrade(records);
  const body = {
    schema: PORTABLE_SCHEMA,
    trades: records.trades.map((trade) => toPortableTrade(trade, tagNames.get(trade.id) ?? [])),
    tags: [...records.tags]
      .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id))
      .map(toPortableTag),
    rules: [...records.rules]
      .sort((left, right) => left.position - right.position || left.id.localeCompare(right.id))
      .map(toPortableRule),
  };
  return `${PORTABLE_HEADER}\n\n${JSON.stringify(body, null, 2)}\n`;
}

function toPortableTrade(trade: Trade, tagNames: readonly string[]): PortableTrade {
  const row: PortableTrade = {
    id: trade.id,
    ticker: trade.symbol,
    side: trade.side,
    qty: plainQuantity(trade.quantityMilli),
    entryPrice: plainDollars(trade.entryPriceCents),
    entryDate: trade.openedAt,
  };
  if (trade.exitPriceCents != null && trade.closedAt != null) {
    row.exitPrice = plainDollars(trade.exitPriceCents);
    row.exitDate = trade.closedAt;
  }
  if (tagNames.length > 0) {
    row.tags = [...tagNames];
  }
  if (trade.notes.length > 0) {
    row.notes = trade.notes;
  }
  return row;
}

function toPortableTag(tag: Tag): PortableTag {
  return { name: tag.name, color: tag.color, archived: tag.archived };
}

function toPortableRule(rule: Rule): PortableRule {
  return { name: rule.name, description: rule.description, active: rule.active };
}

function tagsByTrade(records: JournalRecords): Map<string, string[]> {
  const names = new Map(records.tags.map((tag) => [tag.id, tag.name]));
  const grouped = new Map<string, string[]>();
  for (const link of records.tradeTags) {
    const name = names.get(link.tagId);
    if (!name) {
      continue;
    }
    const existing = grouped.get(link.tradeId);
    if (existing) {
      existing.push(name);
    } else {
      grouped.set(link.tradeId, [name]);
    }
  }
  for (const namesForTrade of grouped.values()) {
    namesForTrade.sort((left, right) => left.localeCompare(right));
  }
  return grouped;
}

function plainQuantity(quantityMilli: number): number {
  const whole = Math.trunc(quantityMilli / 1000);
  const fraction = Math.abs(quantityMilli % 1000);
  if (fraction === 0) {
    return whole;
  }
  const digits = String(fraction).padStart(3, '0').replace(/0+$/, '');
  return Number(`${whole}.${digits}`);
}

function plainDollars(cents: number): number {
  const whole = Math.trunc(Math.abs(cents) / 100);
  const fraction = Math.abs(cents) % 100;
  if (fraction === 0) {
    return whole;
  }
  return Number(`${whole}.${String(fraction).padStart(2, '0')}`);
}
