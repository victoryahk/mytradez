import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  monthCalendar,
  type DayTone,
  type MonthCalendar,
  type MonthDay,
} from '@/src/calc';
import { listTrades, toCalcInput, type Trade } from '@/src/db';
import { useJournal } from '@/src/theme/JournalContext';
import type { Palette } from '@/src/theme/colors';
import { formatSignedCents, sideLabel } from '@/src/trades/format';
import { tradeResult } from '@/src/trades/result';
import { messageOf } from '@/src/ui/message';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarScreen() {
  const { db, colors } = useJournal();
  const router = useRouter();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [trades, setTrades] = useState<Trade[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const timeZone = deviceTimeZone();

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listTrades(db)
        .then((rows) => {
          if (!cancelled) {
            setTrades(rows);
            setError(null);
          }
        })
        .catch((loadError: unknown) => {
          if (!cancelled) {
            setError(messageOf(loadError, 'The calendar could not be loaded.'));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const month = monthCalendar({
    year: cursor.year,
    month: cursor.month,
    timeZone,
    trades: trades.map((trade) => ({ id: trade.id, ...toCalcInput(trade) })),
  });
  const selectedDay = month.weeks.flatMap((week) => week.days).find((day) => day.date === selected) ?? null;
  const byId = new Map(trades.map((trade) => [trade.id, trade]));

  function shift(delta: number) {
    const next = new Date(Date.UTC(cursor.year, cursor.month - 1 + delta, 1));
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 });
    setSelected(null);
  }

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        <View style={styles.header}>
          <MonthButton label="Previous month" text="Previous" onPress={() => shift(-1)} />
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {monthTitle(cursor.year, cursor.month)}
          </Text>
          <MonthButton label="Next month" text="Next" onPress={() => shift(1)} />
        </View>
        {error ? <Text style={{ color: colors.negative, marginBottom: 12 }}>{error}</Text> : null}
        <View style={styles.weekdays}>
          {WEEKDAYS.map((day) => (
            <Text key={day} style={[styles.weekday, { color: colors.muted }]}>
              {day}
            </Text>
          ))}
        </View>
        {month.weeks.map((week) => (
          <View key={week.days[0]?.date ?? 'week'}>
            <View style={styles.week}>
              {week.days.map((day) => (
                <DayCell
                  key={day.date}
                  day={day}
                  selected={day.date === selected}
                  onPress={() => setSelected(day.date)}
                />
              ))}
            </View>
            <Text style={[styles.weekTotal, { color: colors.muted }]}>
              {weekTotalLabel(week.days, week.pnlCents, week.tradeCount)}
            </Text>
          </View>
        ))}
        {selectedDay ? (
          <View style={styles.dayList}>
            <Text accessibilityRole="header" style={[styles.dayTitle, { color: colors.text }]}>
              {longDate(selectedDay.date)}
            </Text>
            {selectedDay.tradeIds.length === 0 ? (
              <Text style={{ color: colors.muted }}>No closed trades.</Text>
            ) : (
              selectedDay.tradeIds.map((id) => {
                const trade = byId.get(id);
                if (!trade) {
                  return null;
                }
                const pnl = tradeResult(trade);
                const amount = pnl?.pnlCents == null ? '—' : formatSignedCents(pnl.pnlCents);
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={`${trade.symbol}, ${sideLabel(trade.side)}, ${amount}`}
                    onPress={() => router.push(`/trade/${id}`)}
                    style={({ pressed }) => [
                      styles.trade,
                      { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.85 : 1 },
                    ]}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{trade.symbol}</Text>
                    <Text style={{ color: colors.muted }}>
                      {sideLabel(trade.side)} · {amount}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function DayCell({ day, selected, onPress }: { day: MonthDay; selected: boolean; onPress: () => void }) {
  const { colors } = useJournal();
  const tone = toneColor(day.tone, colors);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dayAnnouncement(day)}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.day,
        {
          backgroundColor: selected ? colors.accent : colors.card,
          borderColor: tone ?? colors.border,
          opacity: day.inMonth ? (pressed ? 0.85 : 1) : 0.45,
        },
      ]}>
      <Text style={{ color: selected ? colors.accentText : colors.text, fontSize: 13 }}>{dayNumber(day.date)}</Text>
      {day.inMonth && day.tradeCount > 0 ? (
        <Text style={{ color: selected ? colors.accentText : tone, fontSize: 10, fontWeight: '700' }}>
          {formatSignedCents(day.pnlCents)}
        </Text>
      ) : null}
    </Pressable>
  );
}

function MonthButton({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  const { colors } = useJournal();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.monthButton, { opacity: pressed ? 0.8 : 1 }]}>
      <Text style={{ color: colors.accent, fontWeight: '700' }}>{text}</Text>
    </Pressable>
  );
}

function dayAnnouncement(day: MonthDay): string {
  const date = longDate(day.date);
  if (!day.inMonth) {
    return `${date}, outside this month`;
  }
  if (day.tradeCount === 0) {
    return `${date}, no closed trades`;
  }
  return `${date}, ${formatSignedCents(day.pnlCents)}`;
}

function weekTotalLabel(days: MonthCalendar['weeks'][number]['days'], pnlCents: number, tradeCount: number): string {
  const first = days.find((day) => day.inMonth)?.date ?? days[0]?.date ?? '';
  const total = tradeCount === 0 ? 'no closed trades' : formatSignedCents(pnlCents);
  return `Week of ${longDate(first)}, ${total}`;
}

function toneColor(tone: DayTone, colors: Palette): string | null {
  switch (tone) {
    case 'positive':
      return colors.positive;
    case 'negative':
      return colors.negative;
    case 'neutral':
      return colors.muted;
    case 'none':
      return null;
    default: {
      const unexpected: never = tone;
      throw new Error(`Unknown day tone: ${String(unexpected)}`);
    }
  }
}

function deviceTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone.length > 0 ? zone : 'UTC';
}

function monthTitle(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

function longDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return date;
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function dayNumber(date: string): string {
  return String(Number(date.slice(8, 10)));
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 40,
  },
  column: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    flex: 1,
  },
  monthButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  weekdays: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  week: {
    flexDirection: 'row',
    gap: 4,
  },
  day: {
    flex: 1,
    minHeight: 52,
    borderWidth: 2,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  weekTotal: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 10,
  },
  dayList: {
    marginTop: 8,
    gap: 8,
  },
  dayTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  trade: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
});
