import { aggregateStats, type JournalTrade } from '../../calc';
import { formatCents, formatSignedCents } from '../format';
import { openTradesNote, statsEmptyCopy, statsFigures, statsRangeLabel } from '../statsCopy';

function closed(pnlCents: number, stopPriceCents: number | null = null): JournalTrade {
  return {
    side: 'long',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 10000,
    exitPriceCents: 10000 + pnlCents,
    feesCents: 0,
    stopPriceCents,
    openedAt: '2026-03-01T15:00:00.000Z',
    closedAt: '2026-03-02T15:00:00.000Z',
    closedOn: '2026-03-02',
  };
}

describe('statsFigures', () => {
  it('describes closed results in cents, a percent, and a ratio', () => {
    const figures = statsFigures(aggregateStats([closed(200), closed(100), closed(-50), closed(0)]));
    expect(figures.map((figure) => [figure.label, figure.value, figure.tone])).toEqual([
      ['Net P&L', '+$2.50', 'positive'],
      ['Win rate', '50.0%', 'neutral'],
      ['Trades', '4', 'neutral'],
      ['Average win', '+$1.50', 'positive'],
      ['Average loss', '−$0.50', 'negative'],
      ['Profit factor', '6.00', 'neutral'],
      ['Average R', '—', 'empty'],
      ['Best trade', '+$2.00', 'positive'],
      ['Worst trade', '−$0.50', 'negative'],
    ]);
    expect(figures[0]?.wide).toBe(true);
    expect(figures[1]?.wide).toBe(false);
  });

  it('shows the three-trade average as whole cents', () => {
    const figures = statsFigures(aggregateStats([closed(500), closed(190), closed(400)]));
    expect(figures.find((figure) => figure.label === 'Average win')?.value).toBe('+$3.63');
    expect(formatSignedCents(363)).toBe('+$3.63');
    expect(() => formatCents(363.3333333333333)).toThrow(/whole number of cents/);
  });

  it('shows average R only from closed trades that have a stop', () => {
    const figures = statsFigures(
      aggregateStats([closed(100, 9900), closed(-50, 9900), closed(25), closed(0)]),
    );
    expect(figures.find((figure) => figure.label === 'Average R')?.value).toBe('+0.25R');
    expect(figures.find((figure) => figure.label === 'Profit factor')?.value).toBe('2.50');
  });

  it('shows a dash for profit factor when every closed trade won', () => {
    const figures = statsFigures(aggregateStats([closed(40), closed(10)]));
    expect(figures.find((figure) => figure.label === 'Profit factor')?.value).toBe('—');
    expect(figures.find((figure) => figure.label === 'Worst trade')?.value).toBe('—');
    expect(figures.find((figure) => figure.label === 'Best trade')?.value).toBe('+$0.40');
  });

  it('uses a dash when nothing has closed', () => {
    const figures = statsFigures(aggregateStats([]));
    expect(figures.find((figure) => figure.label === 'Net P&L')).toMatchObject({ value: '$0.00', tone: 'neutral' });
    expect(figures.find((figure) => figure.label === 'Win rate')?.value).toBe('—');
    expect(figures.find((figure) => figure.label === 'Trades')?.value).toBe('0');
    expect(figures.find((figure) => figure.label === 'Best trade')?.tone).toBe('empty');
    expect(figures.find((figure) => figure.label === 'Worst trade')?.tone).toBe('empty');
  });
});

describe('stats empty copy', () => {
  it('names the range labels', () => {
    expect(statsRangeLabel('all')).toBe('All');
    expect(statsRangeLabel('month')).toBe('This month');
    expect(statsRangeLabel('last30')).toBe('Last 30 days');
    expect(statsRangeLabel('year')).toBe('This year');
  });

  it('distinguishes an empty journal from an empty range or tag', () => {
    expect(statsEmptyCopy({ range: false, tag: false })).toEqual({
      title: 'No closed trades yet',
      body: 'Close a trade and its result will show up here.',
    });
    expect(statsEmptyCopy({ range: true, tag: false })).toEqual({
      title: 'Nothing closed in this view',
      body: 'No closed trades match this range.',
    });
    expect(statsEmptyCopy({ range: false, tag: true }).body).toBe('No closed trades match this tag.');
    expect(statsEmptyCopy({ range: true, tag: true }).body).toBe('No closed trades match this range and tag.');
  });

  it('counts open trades in plain language', () => {
    expect(openTradesNote(0)).toBeNull();
    expect(openTradesNote(1)).toBe('1 open trade is not included.');
    expect(openTradesNote(2)).toBe('2 open trades are not included.');
  });
});
