import { parseRuleInput, parseTagName, parseTradeInput } from '../validate';
import type { NewTrade } from '../types';

function stock(overrides: Partial<NewTrade> = {}): NewTrade {
  return {
    symbol: ' demo ',
    side: 'long',
    instrument: 'stock',
    status: 'open',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 1000,
    exitPriceCents: null,
    stopPriceCents: null,
    targetPriceCents: null,
    feesCents: 0,
    openedAt: '2026-01-01T14:00:00.000Z',
    closedAt: null,
    notes: '  ',
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
    ...overrides,
  };
}

describe('parseTradeInput', () => {
  it('normalizes a stock that is still open', () => {
    expect(parseTradeInput(stock())).toMatchObject({
      symbol: 'DEMO',
      status: 'open',
      quantityMilli: 1000,
      notes: '',
      exitPriceCents: null,
      optionType: null,
    });
  });

  it('accepts a closed option and three-decimal quantity', () => {
    const parsed = parseTradeInput(
      stock({
        symbol: 'test',
        instrument: 'option',
        status: 'closed',
        quantity: 1.001,
        multiplier: 100,
        exitPriceCents: 250,
        closedAt: '2026-01-02T15:00:00.000Z',
        optionType: 'call',
        strikeCents: 5000,
        expiration: '2024-02-29',
        underlying: 'test',
      }),
    );
    expect(parsed.symbol).toBe('TEST');
    expect(parsed.quantityMilli).toBe(1001);
    expect(parsed.optionType).toBe('call');
    expect(parsed.expiration).toBe('2024-02-29');
    expect(parsed.openedAt).toBe('2026-01-01T14:00:00.000Z');
    expect(parsed.closedAt).toBe('2026-01-02T15:00:00.000Z');
  });

  it('stores timestamps as ISO UTC and rejects a close before the open', () => {
    const openedAt = parseTradeInput(stock({ openedAt: '2026-01-02T10:00:00-05:00' })).openedAt;
    expect(openedAt).toBe('2026-01-02T15:00:00.000Z');
    expect(parseTradeInput(stock({ openedAt: 'Jan 2, 2026 10:00 UTC' })).openedAt).toBe(
      '2026-01-02T10:00:00.000Z',
    );
    expect(openedAt < '2026-01-05T15:00:00.000Z').toBe(true);
    expect(() =>
      parseTradeInput(
        stock({
          status: 'closed',
          exitPriceCents: 1100,
          openedAt: '2026-01-05T15:00:00.000Z',
          closedAt: '2026-01-02T15:00:00.000Z',
        }),
      ),
    ).toThrow(/before open/i);
  });

  it('requires multiplier 1 for stocks and 100 for options', () => {
    expect(() => parseTradeInput(stock({ multiplier: 2 }))).toThrow(/multiplier of 1/);
    expect(() =>
      parseTradeInput(
        stock({
          instrument: 'option',
          multiplier: 1,
          status: 'closed',
          exitPriceCents: 100,
          closedAt: '2026-01-02T15:00:00.000Z',
          optionType: 'call',
          strikeCents: 5000,
          expiration: '2026-02-20',
          underlying: 'TEST',
        }),
      ),
    ).toThrow(/multiplier of 100/);
  });

  it('rejects stock option fields, incomplete options, and a bad lifecycle', () => {
    expect(() => parseTradeInput(stock({ strikeCents: 100 }))).toThrow(/stock/i);
    expect(() => parseTradeInput(stock({ instrument: 'option', optionType: 'put' }))).toThrow(
      /option/i,
    );
    expect(() => parseTradeInput(stock({ exitPriceCents: 1100 }))).toThrow(/open/i);
    expect(() => parseTradeInput(stock({ status: 'closed', exitPriceCents: 1100 }))).toThrow(
      /close time/i,
    );
  });

  it('normalizes a ticker and rejects one that is still not a symbol', () => {
    expect(parseTradeInput(stock({ symbol: ' brk. b ' })).symbol).toBe('BRK.B');
    expect(parseTradeInput(stock({ symbol: 'btc/usd' })).symbol).toBe('BTC/USD');
    expect(parseTradeInput(stock({ symbol: 'brk\u2013b' })).symbol).toBe('BRK-B');
    expect(parseTradeInput(stock({ symbol: '$NVDA' })).symbol).toBe('NVDA');
    expect(parseTradeInput(stock({ symbol: ' \u200B$$nvda\uFEFF ' })).symbol).toBe('NVDA');
    expect(parseTradeInput(stock({ symbol: '\uFF04brk.b' })).symbol).toBe('BRK.B');
    expect(
      parseTradeInput(
        stock({
          instrument: 'option',
          multiplier: 100,
          underlying: ' brk. b ',
          optionType: 'call',
          strikeCents: 100,
          expiration: '2026-06-19',
        }),
      ).underlying,
    ).toBe('BRK.B');
    expect(() => parseTradeInput(stock({ symbol: 'AAPL!' }))).toThrow(/10 letters/i);
    expect(() => parseTradeInput(stock({ symbol: 'ABCDEFGHIJK' }))).toThrow(/10 letters/i);
  });

  it('rejects a bad symbol, a fourth decimal, and an impossible expiration', () => {
    expect(() => parseTradeInput(stock({ symbol: 'BAD!' }))).toThrow(/10 letters/i);
    expect(() => parseTradeInput(stock({ quantity: 1.0001 }))).toThrow(/decimal/i);
    expect(() =>
      parseTradeInput(
        stock({
          instrument: 'option',
          status: 'closed',
          exitPriceCents: 1,
          closedAt: '2026-01-02T00:00:00.000Z',
          optionType: 'put',
          strikeCents: 1,
          expiration: '2023-02-29',
          underlying: 'TEST',
        }),
      ),
    ).toThrow(/expiration/i);
  });

  it('accepts crypto and other with a target, and stores an option underlying', () => {
    expect(parseTradeInput(stock({ instrument: 'crypto', targetPriceCents: 2500 })).instrument).toBe(
      'crypto',
    );
    expect(parseTradeInput(stock({ instrument: 'other' })).multiplier).toBe(1);
    const option = parseTradeInput(
      stock({
        instrument: 'option',
        multiplier: 100,
        underlying: ' demo ',
        optionType: 'put',
        strikeCents: 40000,
        expiration: '2026-06-19',
        screenshotPath: ' file:///screenshots/demo.jpg ',
        targetPriceCents: 150,
      }),
    );
    expect(option.underlying).toBe('DEMO');
    expect(option.targetPriceCents).toBe(150);
    expect(option.screenshotPath).toBe('file:///screenshots/demo.jpg');
  });

  it('rejects option fields on other instruments, a remote screenshot, and a missing underlying', () => {
    expect(() => parseTradeInput(stock({ instrument: 'crypto', underlying: 'TEST' }))).toThrow(
      /crypto/i,
    );
    expect(() => parseTradeInput(stock({ screenshotPath: 'https://example.com/shot.png' }))).toThrow(
      /this device/i,
    );
    expect(() =>
      parseTradeInput(
        stock({
          instrument: 'option',
          multiplier: 100,
          optionType: 'call',
          strikeCents: 100,
          expiration: '2026-06-19',
        }),
      ),
    ).toThrow(/underlying/i);
  });
});

describe('parseTagName and parseRuleInput', () => {
  it('trims a tag and rejects an empty one', () => {
    expect(parseTagName('  Earnings  ')).toBe('Earnings');
    expect(() => parseTagName('   ')).toThrow(/tag name/i);
  });

  it('trims a rule', () => {
    expect(parseRuleInput({ name: ' Wait ', description: '  for the open ', active: true })).toEqual({
      name: 'Wait',
      description: 'for the open',
      active: true,
    });
  });
});
