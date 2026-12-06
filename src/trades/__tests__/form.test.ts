import {
  calendarDayFromTimestamp,
  emptyTradeForm,
  formatDay,
  formatTimestamp,
  moreDetailsHasError,
  numberFieldProps,
  plainTradeError,
  tickerFieldProps,
  tradeToForm,
  validateTradeForm,
  withCalendarDay,
  withTradeDate,
  type TradeFormValues,
} from '../form';

function storedTrade(overrides: {
  openedAt: string;
  closedAt: string | null;
  exitPriceCents: number | null;
}) {
  return {
    symbol: 'DEMO',
    instrument: 'stock' as const,
    side: 'long' as const,
    quantityMilli: 1000,
    entryPriceCents: 1000,
    stopPriceCents: null,
    targetPriceCents: null,
    feesCents: 0,
    notes: '',
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
    ...overrides,
  };
}

function values(overrides: Partial<TradeFormValues> = {}): TradeFormValues {
  return {
    symbol: 'demo',
    instrument: 'stock',
    side: 'long',
    quantity: '1.5',
    entryPrice: '10.50',
    openedAt: '2026-01-02T10:00:00-08:00',
    exitPrice: '',
    closedAt: '',
    fees: '',
    stopPrice: '',
    targetPrice: '',
    notes: '  note  ',
    screenshotPath: '',
    underlying: '',
    optionType: '',
    strike: '',
    expiration: '',
    tagIds: [],
    ...overrides,
  };
}

describe('validateTradeForm', () => {
  it('accepts an open stock and stores the multiplier from the instrument', () => {
    const result = validateTradeForm(values({ targetPrice: '12', screenshotPath: ' file:///shot.jpg ' }));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.trade).toMatchObject({
      symbol: 'DEMO',
      instrument: 'stock',
      status: 'open',
      quantity: 1.5,
      multiplier: 1,
      entryPriceCents: 1050,
      exitPriceCents: null,
      closedAt: null,
      feesCents: 0,
      targetPriceCents: 1200,
      notes: 'note',
      screenshotPath: 'file:///shot.jpg',
      openedAt: '2026-01-02T18:00:00.000Z',
    });
  });

  it('accepts a closed option and hides option fields for crypto', () => {
    const option = validateTradeForm(
      values({
        symbol: 'test',
        instrument: 'option',
        side: 'short',
        quantity: '3',
        entryPrice: '2.15',
        exitPrice: '0',
        closedAt: '2026-01-03T17:30:00Z',
        fees: '1.30',
        stopPrice: '3',
        underlying: 'demo',
        optionType: 'call',
        strike: '50',
        expiration: '2026-06-19',
        tagIds: ['a', 'a'],
      }),
    );
    expect(option.ok).toBe(true);
    if (!option.ok) {
      return;
    }
    expect(option.value.trade).toMatchObject({
      symbol: 'TEST',
      status: 'closed',
      multiplier: 100,
      entryPriceCents: 215,
      exitPriceCents: 0,
      feesCents: 130,
      stopPriceCents: 300,
      underlying: 'DEMO',
      optionType: 'call',
      strikeCents: 5000,
      expiration: '2026-06-19',
    });
    expect(option.value.tagIds).toEqual(['a']);

    const crypto = validateTradeForm(
      values({
        instrument: 'crypto',
        underlying: 'TEST',
        optionType: 'put',
        strike: '1',
        expiration: '2026-06-19',
      }),
    );
    expect(crypto.ok).toBe(true);
    if (!crypto.ok) {
      return;
    }
    expect(crypto.value.trade).toMatchObject({
      instrument: 'crypto',
      multiplier: 1,
      underlying: null,
      optionType: null,
      strikeCents: null,
      expiration: null,
    });
  });

  it('reports field errors for a partial exit, a bad price, and a timestamp without a zone', () => {
    const partial = validateTradeForm(values({ exitPrice: '11' }));
    expect(partial.ok).toBe(true);
    if (!partial.ok) {
      return;
    }
    expect(partial.value.trade.status).toBe('closed');
    expect(partial.value.trade.exitPriceCents).toBe(1100);
    expect(partial.value.trade.closedAt).toBe(partial.value.trade.openedAt);

    const timeOnly = validateTradeForm(values({ closedAt: '2026-01-03T17:30:00Z' }));
    expect(timeOnly.ok).toBe(false);
    if (timeOnly.ok) {
      return;
    }
    expect(timeOnly.errors.exitPrice).toMatch(/exit price/i);

    const price = validateTradeForm(values({ entryPrice: '10.555' }));
    expect(price.ok).toBe(false);
    if (price.ok) {
      return;
    }
    expect(price.errors.entryPrice).toMatch(/2 decimal/i);

    const zone = validateTradeForm(values({ openedAt: '2026-01-02T10:00:00' }));
    expect(zone.ok).toBe(false);
    if (zone.ok) {
      return;
    }
    expect(zone.errors.openedAt).toMatch(/timezone/i);

    const remote = validateTradeForm(values({ screenshotPath: 'https://example.com/a.png' }));
    expect(remote.ok).toBe(false);
    if (remote.ok) {
      return;
    }
    expect(remote.errors.screenshotPath).toMatch(/this device/i);
  });

  it('rejects a close that is an earlier instant, and an option with no underlying', () => {
    const order = validateTradeForm(
      values({
        openedAt: '2026-01-02T10:00:00-08:00',
        exitPrice: '11',
        closedAt: '2026-01-02T17:00:00Z',
      }),
    );
    expect(order.ok).toBe(false);
    if (order.ok) {
      return;
    }
    expect(order.errors.closedAt).toMatch(/before the entry/i);
    expect(order.errors.form).toBeUndefined();

    const option = validateTradeForm(
      values({
        instrument: 'option',
        optionType: 'put',
        strike: '10',
        expiration: '2026-06-19',
      }),
    );
    expect(option.ok).toBe(false);
    if (option.ok) {
      return;
    }
    expect(option.errors.underlying).toMatch(/underlying/i);
    expect(option.errors.optionType).toBeUndefined();
  });

  it('normalizes a ticker from the phone keyboard', () => {
    const spaced = validateTradeForm(values({ symbol: ' brk. b ' }));
    expect(spaced.ok).toBe(true);
    if (!spaced.ok) {
      return;
    }
    expect(spaced.value.trade.symbol).toBe('BRK.B');

    const slash = validateTradeForm(values({ symbol: 'btc/usd' }));
    expect(slash.ok).toBe(true);
    if (!slash.ok) {
      return;
    }
    expect(slash.value.trade.symbol).toBe('BTC/USD');

    const dash = validateTradeForm(values({ symbol: 'brk\u2013b' }));
    expect(dash.ok).toBe(true);
    if (!dash.ok) {
      return;
    }
    expect(dash.value.trade.symbol).toBe('BRK-B');

    const cashtag = validateTradeForm(values({ symbol: ' $nvda ' }));
    expect(cashtag.ok).toBe(true);
    if (!cashtag.ok) {
      return;
    }
    expect(cashtag.value.trade.symbol).toBe('NVDA');

    const ten = validateTradeForm(values({ symbol: 'abcdefghi1' }));
    expect(ten.ok).toBe(true);

    const empty = validateTradeForm(values({ symbol: '   ' }));
    expect(empty.ok).toBe(false);
    if (empty.ok) {
      return;
    }
    expect(empty.errors.symbol).toMatch(/ticker/i);
    expect(empty.errors.form).toBeUndefined();

    const invalid = validateTradeForm(values({ symbol: 'AAPL!' }));
    expect(invalid.ok).toBe(false);
    if (invalid.ok) {
      return;
    }
    expect(invalid.errors.symbol).toMatch(/10 letters/i);
    expect(invalid.errors.form).toBeUndefined();

    const long = validateTradeForm(values({ symbol: 'ABCDEFGHIJK' }));
    expect(long.ok).toBe(false);
    if (long.ok) {
      return;
    }
    expect(long.errors.symbol).toMatch(/10 letters/i);
  });

  it('accepts a leading decimal from the number pad', () => {
    const result = validateTradeForm(values({ quantity: '.5', entryPrice: '.25', fees: '.5' }));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.trade.quantity).toBe(0.5);
    expect(result.value.trade.entryPriceCents).toBe(25);
    expect(result.value.trade.feesCents).toBe(50);
  });

  it('logs an open trade from the ticker, side, price, quantity, and today', () => {
    const form = emptyTradeForm(new Date('2026-04-02T15:00:00.000Z'));
    const result = validateTradeForm({
      ...form,
      symbol: 'demo',
      quantity: '2',
      entryPrice: '10',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.trade).toMatchObject({
      symbol: 'DEMO',
      side: 'long',
      instrument: 'stock',
      status: 'open',
      quantity: 2,
      entryPriceCents: 1000,
      exitPriceCents: null,
      closedAt: null,
      feesCents: 0,
    });
  });

  it('defaults the date to today and keeps the clock when the day changes', () => {
    const now = new Date('2026-06-15T18:30:00.000Z');
    const form = emptyTradeForm(now);
    expect(calendarDayFromTimestamp(form.openedAt)).toBe(formatDay(now));
    const moved = withCalendarDay(form.openedAt, '2026-06-20');
    expect(calendarDayFromTimestamp(moved)).toBe('2026-06-20');
    const original = new Date(form.openedAt);
    const next = new Date(moved);
    expect(next.getHours()).toBe(original.getHours());
    expect(next.getMinutes()).toBe(original.getMinutes());
  });

  it('opens more details only for errors inside that section', () => {
    expect(moreDetailsHasError({})).toBe(false);
    expect(moreDetailsHasError({ symbol: 'Enter a ticker.', exitPrice: 'Add an exit price.' })).toBe(false);
    expect(moreDetailsHasError({ openedAt: 'Enter a date.' })).toBe(false);
    expect(moreDetailsHasError({ closedAt: 'Exit time is before the entry.' })).toBe(true);
    expect(moreDetailsHasError({ fees: 'Fees must be a dollar amount with at most 2 decimal places' })).toBe(true);
  });

  it('changes the entry day from the date alone and keeps the clock', () => {
    const openedAt = formatTimestamp(new Date(2026, 3, 2, 9, 5, 0));
    const moved = withTradeDate({ openedAt, closedAt: '' }, '2026-04-10');
    expect(calendarDayFromTimestamp(moved.openedAt)).toBe('2026-04-10');
    expect(new Date(moved.openedAt).getHours()).toBe(9);
    expect(new Date(moved.openedAt).getMinutes()).toBe(5);
    expect(moved.closedAt).toBe('');
  });

  it('keeps the friendly save message and shows the underlying error', () => {
    expect(plainTradeError(new Error('UNIQUE constraint failed: trades.symbol'))).toEqual({
      message: 'This trade could not be saved.',
      detail: 'UNIQUE constraint failed: trades.symbol',
    });
    expect(plainTradeError(new Error('Trade not found'))).toEqual({
      message: 'This trade is not in the journal.',
      detail: 'Trade not found',
    });
    expect(plainTradeError(new Error('   '))).toEqual({
      message: 'This trade could not be saved.',
      detail: 'Unknown error',
    });
  });

  it('uses the decimal keypad for amounts', () => {
    expect(numberFieldProps).toEqual({ keyboardType: 'decimal-pad', inputMode: 'decimal' });
  });

  it('keeps the ticker field from autocorrecting', () => {
    expect(tickerFieldProps).toEqual({
      autoCapitalize: 'characters',
      autoCorrect: false,
      autoComplete: 'off',
      spellCheck: false,
      keyboardType: 'ascii-capable',
      textContentType: 'none',
    });
  });

  it('writes picker timestamps with an offset that survive validation', () => {
    const date = new Date('2026-06-15T18:30:00.000Z');
    const stamp = formatTimestamp(date);
    expect(stamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    expect(Date.parse(stamp)).toBe(date.getTime());
    const result = validateTradeForm(values({ openedAt: stamp }));
    expect(result.ok).toBe(true);
  });

  it('follows an earlier or later date when the close was stored at the entry time', () => {
    const openedAt = formatTimestamp(new Date(2026, 0, 10, 9, 15, 0));
    const form = tradeToForm(storedTrade({ openedAt, closedAt: openedAt, exitPriceCents: 1100 }), []);
    expect(form.closedAt).toBe('');
    expect(
      tradeToForm(
        storedTrade({
          openedAt: '2026-01-02T18:00:00.000Z',
          closedAt: '2026-01-02T10:00:00-08:00',
          exitPriceCents: 1100,
        }),
        [],
      ).closedAt,
    ).toBe('');

    const earlier = withTradeDate(form, '2026-01-03');
    const earlierSaved = validateTradeForm({ ...form, ...earlier, exitPrice: '11' });
    expect(earlierSaved.ok).toBe(true);
    if (!earlierSaved.ok) {
      return;
    }
    expect(calendarDayFromTimestamp(earlierSaved.value.trade.openedAt)).toBe('2026-01-03');
    expect(earlierSaved.value.trade.closedAt).toBe(earlierSaved.value.trade.openedAt);

    const later = withTradeDate(form, '2026-01-20');
    const laterSaved = validateTradeForm({ ...form, ...later, exitPrice: '11' });
    expect(laterSaved.ok).toBe(true);
    if (!laterSaved.ok) {
      return;
    }
    expect(calendarDayFromTimestamp(laterSaved.value.trade.openedAt)).toBe('2026-01-20');
    expect(laterSaved.value.trade.closedAt).toBe(laterSaved.value.trade.openedAt);
  });

  it('moves a same-day exit onto the new date and keeps its clock', () => {
    const openedAt = formatTimestamp(new Date(2026, 0, 10, 9, 15, 0));
    const closedAt = formatTimestamp(new Date(2026, 0, 10, 15, 45, 0));
    const earlier = withTradeDate({ openedAt, closedAt }, '2025-12-20');
    expect(calendarDayFromTimestamp(earlier.openedAt)).toBe('2025-12-20');
    expect(calendarDayFromTimestamp(earlier.closedAt)).toBe('2025-12-20');
    expect(new Date(earlier.openedAt).getHours()).toBe(9);
    expect(new Date(earlier.closedAt).getHours()).toBe(15);
    expect(new Date(earlier.closedAt).getMinutes()).toBe(45);

    const later = withTradeDate({ openedAt, closedAt }, '2026-02-02');
    expect(calendarDayFromTimestamp(later.openedAt)).toBe('2026-02-02');
    expect(calendarDayFromTimestamp(later.closedAt)).toBe('2026-02-02');
    expect(new Date(later.closedAt).getHours()).toBe(15);
    expect(new Date(later.closedAt).getMinutes()).toBe(45);
  });

  it('leaves an exit time that is on a different day', () => {
    const openedAt = formatTimestamp(new Date(2026, 0, 10, 9, 0, 0));
    const closedAt = formatTimestamp(new Date(2026, 0, 14, 16, 45, 0));
    const earlier = withTradeDate({ openedAt, closedAt }, '2026-01-01');
    const later = withTradeDate({ openedAt, closedAt }, '2026-02-01');
    expect(earlier.closedAt).toBe(closedAt);
    expect(later.closedAt).toBe(closedAt);
    expect(calendarDayFromTimestamp(earlier.openedAt)).toBe('2026-01-01');
    expect(calendarDayFromTimestamp(later.openedAt)).toBe('2026-02-01');
  });

  it('reloads a stored trade into the form', () => {
    const form = tradeToForm(
      {
        symbol: 'TEST',
        instrument: 'option',
        side: 'short',
        quantityMilli: 2500,
        entryPriceCents: 215,
        exitPriceCents: null,
        stopPriceCents: 300,
        targetPriceCents: null,
        feesCents: 0,
        openedAt: '2026-01-02T18:00:00.000Z',
        closedAt: null,
        notes: '',
        screenshotPath: null,
        underlying: 'DEMO',
        optionType: 'call',
        strikeCents: 5000,
        expiration: '2026-06-19',
      },
      ['tag-1'],
    );
    expect(form.quantity).toBe('2.5');
    expect(form.entryPrice).toBe('2.15');
    expect(form.exitPrice).toBe('');
    expect(form.tagIds).toEqual(['tag-1']);
    const parsed = validateTradeForm(form);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.trade.quantity).toBe(2.5);
    expect(parsed.value.trade.multiplier).toBe(100);
  });
});
