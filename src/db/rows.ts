import type { Instrument, OptionType, Side, TradeStatus } from '../model';
import type { Rule, Tag, Trade, TradeRuleCheck } from './types';

export type TradeRow = {
  id: string;
  symbol: string;
  side: string;
  instrument: string;
  status: string;
  quantity_milli: number;
  multiplier: number;
  entry_price_cents: number;
  exit_price_cents: number | null;
  stop_price_cents: number | null;
  target_price_cents: number | null;
  fees_cents: number;
  opened_at: string;
  closed_at: string | null;
  notes: string;
  screenshot_path: string | null;
  underlying: string | null;
  option_type: string | null;
  strike_cents: number | null;
  expiration: string | null;
  created_at: string;
  updated_at: string;
};

export type TagRow = {
  id: string;
  name: string;
  color: string;
  archived: number;
  created_at: string;
};

export type RuleRow = {
  id: string;
  name: string;
  description: string;
  active: number;
  position: number;
  created_at: string;
  updated_at: string;
};

export type TradeRuleCheckRow = {
  trade_id: string;
  rule_id: string;
  followed: number;
};

export function mapTrade(row: TradeRow): Trade {
  return {
    id: row.id,
    symbol: row.symbol,
    side: asSide(row.side),
    instrument: asInstrument(row.instrument),
    status: asStatus(row.status),
    quantityMilli: row.quantity_milli,
    multiplier: row.multiplier,
    entryPriceCents: row.entry_price_cents,
    exitPriceCents: row.exit_price_cents,
    stopPriceCents: row.stop_price_cents,
    targetPriceCents: row.target_price_cents,
    feesCents: row.fees_cents,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    notes: row.notes,
    screenshotPath: row.screenshot_path,
    underlying: row.underlying,
    optionType: row.option_type == null ? null : asOptionType(row.option_type),
    strikeCents: row.strike_cents,
    expiration: row.expiration,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    archived: row.archived === 1,
    createdAt: row.created_at,
  };
}

export function mapRule(row: RuleRow): Rule {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    active: row.active === 1,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapRuleCheck(row: TradeRuleCheckRow): TradeRuleCheck {
  return {
    tradeId: row.trade_id,
    ruleId: row.rule_id,
    followed: row.followed === 1,
  };
}

function asSide(value: string): Side {
  switch (value) {
    case 'long':
    case 'short':
      return value;
    default:
      throw new Error(`Unknown side in the database: ${value}`);
  }
}

function asInstrument(value: string): Instrument {
  switch (value) {
    case 'stock':
    case 'option':
    case 'crypto':
    case 'other':
      return value;
    default:
      throw new Error(`Unknown instrument in the database: ${value}`);
  }
}

function asStatus(value: string): TradeStatus {
  switch (value) {
    case 'open':
    case 'closed':
      return value;
    default:
      throw new Error(`Unknown status in the database: ${value}`);
  }
}

function asOptionType(value: string): OptionType {
  switch (value) {
    case 'call':
    case 'put':
      return value;
    default:
      throw new Error(`Unknown option type in the database: ${value}`);
  }
}
