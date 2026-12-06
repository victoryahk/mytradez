import { calendarDayFromTimestamp, emptyTradeForm, validateTradeForm } from '../form';
import { parseTradeLink, prefillTradeLink, tradeLinkKey, tradeLinkQueryFromParams } from '../link';

const NOW = new Date('2026-08-01T15:00:00.000Z');
const TAGS = [
  { id: 'tag-sample', name: 'Sample setup' },
  { id: 'tag-paper', name: 'Paper' },
];

describe('mytradez://trade/new', () => {
  it('prefills a new trade the form accepts', () => {
    const query = parseTradeLink(
      'mytradez://trade/new?ticker=demo&side=short&qty=2.5&entry=25.5&date=2026-06-01&exit=26.25&tags=Sample%20setup',
    );
    const values = prefillTradeLink(query ?? undefined, TAGS, NOW);
    expect(values).toMatchObject({
      symbol: 'DEMO',
      side: 'short',
      quantity: '2.5',
      entryPrice: '25.50',
      exitPrice: '26.25',
      tagIds: ['tag-sample'],
    });
    expect(calendarDayFromTimestamp(values.openedAt)).toBe('2026-06-01');
    const result = validateTradeForm(values);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.trade).toMatchObject({
      symbol: 'DEMO',
      side: 'short',
      quantity: 2.5,
      entryPriceCents: 2550,
      exitPriceCents: 2625,
      status: 'closed',
    });
    expect(result.value.tagIds).toEqual(['tag-sample']);
  });

  it('drops a bad param and keeps the valid ones', () => {
    const query = parseTradeLink(
      'mytradez://trade/new?ticker=nope!&side=short&qty=1.2345&entry=10.555&date=June&exit=-3&tags=Missing,Paper',
    );
    const values = prefillTradeLink(query ?? undefined, TAGS, NOW);
    const blank = emptyTradeForm(NOW);
    expect(values.symbol).toBe('');
    expect(values.side).toBe('short');
    expect(values.quantity).toBe('');
    expect(values.entryPrice).toBe('');
    expect(values.exitPrice).toBe('');
    expect(values.openedAt).toBe(blank.openedAt);
    expect(values.tagIds).toEqual(['tag-paper']);
    expect(values.instrument).toBe('stock');
  });

  it('reads a hostless link, repeated tags, and a dollar sign', () => {
    const query = parseTradeLink('mytradez:///trade/new?ticker=TEST&entry=%2410.50&tags=Paper&tags=sample%20setup');
    expect(query?.entry).toBe('$10.50');
    expect(query?.tags).toBe('Paper,sample setup');
    const values = prefillTradeLink(query ?? undefined, TAGS, NOW);
    expect(values.symbol).toBe('TEST');
    expect(values.entryPrice).toBe('10.50');
    expect(values.tagIds).toEqual(['tag-paper', 'tag-sample']);
  });

  it('ignores a link that is not the new-trade screen', () => {
    expect(parseTradeLink('https://example.com/trade/new?ticker=DEMO')).toBeNull();
    expect(parseTradeLink('mytradez://trade/edit?ticker=DEMO')).toBeNull();
    expect(parseTradeLink('not a url')).toBeNull();
    const blank = parseTradeLink('mytradez://trade/new');
    expect(prefillTradeLink(blank ?? undefined, TAGS, NOW)).toEqual(emptyTradeForm(NOW));
    expect(tradeLinkKey(blank ?? undefined)).toBe('new');
    expect(tradeLinkKey({ ticker: 'DEMO' })).not.toBe('new');
  });

  it('reads the params expo-router passes the screen', () => {
    const query = tradeLinkQueryFromParams({
      ticker: 'demo',
      side: ['LONG'],
      qty: '1',
      tags: ['Paper', 'Missing'],
    });
    const values = prefillTradeLink(query, TAGS, NOW);
    expect(values.symbol).toBe('DEMO');
    expect(values.side).toBe('long');
    expect(values.quantity).toBe('1');
    expect(values.tagIds).toEqual(['tag-paper']);
  });
});
