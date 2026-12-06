import { calendarDay, monthCalendar, type CalendarTrade } from '../calendar';

function trade(id: string, closedAt: string | null, exitPriceCents: number | null): CalendarTrade {
  return {
    id,
    side: 'long',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 10000,
    exitPriceCents,
    feesCents: 0,
    stopPriceCents: null,
    openedAt: '2026-05-01T15:00:00.000Z',
    closedAt,
  };
}

describe('calendarDay', () => {
  it('uses the local day across the America/Los_Angeles spring-forward', () => {
    expect(calendarDay('2026-03-08T07:30:00.000Z', 'America/Los_Angeles')).toBe('2026-03-07');
    expect(calendarDay('2026-03-08T10:30:00.000Z', 'America/Los_Angeles')).toBe('2026-03-08');
  });
});

describe('monthCalendar', () => {
  it('spans six weeks when the month starts on Friday and has 31 days', () => {
    const month = monthCalendar({
      year: 2026,
      month: 5,
      timeZone: 'America/Los_Angeles',
      trades: [],
    });
    expect(month.weeks).toHaveLength(6);
    expect(month.weeks[0]?.days[0]).toMatchObject({ date: '2026-04-26', inMonth: false, tone: 'none' });
    expect(month.weeks[0]?.days[5]).toMatchObject({ date: '2026-05-01', inMonth: true });
    expect(month.weeks[5]?.days.map((day) => day.date)).toEqual([
      '2026-05-31',
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
      '2026-06-04',
      '2026-06-05',
      '2026-06-06',
    ]);
    expect(month.weeks[5]?.days[0]?.inMonth).toBe(true);
    expect(month.weeks[5]?.days[1]?.inMonth).toBe(false);
  });

  it('sums closed trades on the local day and leaves open trades out of the week', () => {
    const month = monthCalendar({
      year: 2026,
      month: 5,
      timeZone: 'America/Los_Angeles',
      trades: [
        trade('up', '2026-05-04T18:00:00.000Z', 11000),
        trade('down', '2026-05-04T20:00:00.000Z', 9750),
        trade('later', '2026-05-11T18:00:00.000Z', 10100),
        trade('open', null, null),
      ],
    });
    const may4 = month.weeks[1]?.days[1];
    expect(may4).toMatchObject({
      date: '2026-05-04',
      pnlCents: 750,
      tradeCount: 2,
      tone: 'positive',
      tradeIds: ['up', 'down'],
    });
    expect(month.weeks[1]?.pnlCents).toBe(750);
    expect(month.weeks[1]?.tradeCount).toBe(2);
    const may11 = month.weeks[2]?.days[1];
    expect(may11).toMatchObject({ date: '2026-05-11', pnlCents: 100, tone: 'positive', tradeIds: ['later'] });
    expect(month.weeks[2]?.pnlCents).toBe(100);
    const monthTotal = month.weeks.reduce((total, week) => total + week.pnlCents, 0);
    expect(monthTotal).toBe(850);
    const ids = month.weeks.flatMap((week) => week.days.flatMap((day) => day.tradeIds));
    expect(ids).not.toContain('open');
  });

  it('marks a losing day negative and a break-even day neutral', () => {
    const loss = monthCalendar({
      year: 2026,
      month: 5,
      timeZone: 'UTC',
      trades: [trade('loss', '2026-05-06T18:00:00.000Z', 9000)],
    });
    const losingDay = loss.weeks.flatMap((week) => week.days).find((item) => item.date === '2026-05-06');
    expect(losingDay).toMatchObject({ pnlCents: -1000, tradeCount: 1, tone: 'negative' });

    const month = monthCalendar({
      year: 2026,
      month: 5,
      timeZone: 'UTC',
      trades: [trade('flat', '2026-05-04T18:00:00.000Z', 10000)],
    });
    const day = month.weeks.flatMap((week) => week.days).find((item) => item.date === '2026-05-04');
    expect(day).toMatchObject({ pnlCents: 0, tradeCount: 1, tone: 'neutral' });
  });
});
