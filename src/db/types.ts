import type { Instrument, OptionType, Side, TradeStatus } from '../model';

export type Trade = {
  id: string;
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
  createdAt: string;
  updatedAt: string;
};

export type NewTrade = {
  symbol: string;
  side: Side;
  instrument: Instrument;
  status: TradeStatus;
  /** Shares or contracts, up to 3 decimal places. */
  quantity: number;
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

export type Tag = {
  id: string;
  name: string;
  color: string;
  archived: boolean;
  createdAt: string;
};

export type Rule = {
  id: string;
  name: string;
  description: string;
  active: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
};

export type NewRule = {
  name: string;
  description: string;
  active: boolean;
};

export type TradeRuleCheck = {
  tradeId: string;
  ruleId: string;
  followed: boolean;
};
