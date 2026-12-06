import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  aggregateStats,
  calendarDay,
  equityCurve,
  selectStatsTrades,
  STATS_RANGES,
  type AggregateStats,
  type EquityPoint,
  type StatsRange,
} from '@/src/calc';
import { listActiveTags, listTradeTagIds, listTrades, toCalcInput, type Tag, type Trade } from '@/src/db';
import { useJournal } from '@/src/theme/JournalContext';
import type { Palette } from '@/src/theme/colors';
import {
  openTradesNote,
  statsEmptyCopy,
  statsFigures,
  statsRangeLabel,
  type StatsFigure,
  type StatsTone,
} from '@/src/trades/statsCopy';
import { EquityChart } from '@/src/ui/EquityChart';
import { messageOf } from '@/src/ui/message';
import { ChoiceRow, PrimaryButton } from '@/src/ui/trade/fields';

const ANY_TAG = 'any';

export default function StatsScreen() {
  const { db, colors } = useJournal();
  const router = useRouter();
  const [range, setRange] = useState<StatsRange>('all');
  const [tagId, setTagId] = useState<string | null>(null);
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [tags, setTags] = useState<Tag[] | null>(null);
  const [links, setLinks] = useState<{ tradeId: string; tagId: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([listTrades(db), listActiveTags(db), listTradeTagIds(db)])
        .then(([nextTrades, nextTags, nextLinks]) => {
          if (!cancelled) {
            setTrades(nextTrades);
            setTags(nextTags);
            setLinks(nextLinks);
            setError(null);
          }
        })
        .catch((loadError: unknown) => {
          if (!cancelled) {
            setError(messageOf(loadError, 'Stats could not be loaded.'));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  const ready = trades != null && tags != null && links != null;
  const selectedTagId = tagId != null && tags?.some((tag) => tag.id === tagId) ? tagId : null;
  const filtered = range !== 'all' || selectedTagId != null;
  let stats: AggregateStats | null = null;
  let equity: EquityPoint[] = [];
  let calcError: string | null = null;
  if (ready) {
    try {
      const view = buildStats(trades, links, {
        range,
        tagId: selectedTagId,
        timeZone: deviceTimeZone(),
      });
      stats = view.stats;
      equity = view.equity;
    } catch (calcFailure: unknown) {
      calcError = messageOf(calcFailure, 'Stats could not be calculated.');
    }
  }
  const problem = error ?? calcError;
  const empty =
    stats != null && stats.closedCount === 0
      ? statsEmptyCopy({ range: range !== 'all', tag: selectedTagId != null })
      : null;
  const note = stats == null ? null : openTradesNote(stats.openCount);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          Stats
        </Text>
        <Text style={[styles.intro, { color: colors.muted }]}>Closed trades only.</Text>
        <ChoiceRow
          label="Range"
          value={range}
          options={STATS_RANGES.map((item) => ({ value: item, label: statsRangeLabel(item) }))}
          onChange={setRange}
        />
        {tags != null && tags.length > 0 ? (
          <ChoiceRow
            label="Tag"
            value={selectedTagId ?? ANY_TAG}
            options={[
              { value: ANY_TAG, label: 'Any' },
              ...tags.map((tag) => ({ value: tag.id, label: tag.name })),
            ]}
            onChange={(value) => setTagId(value === ANY_TAG ? null : value)}
          />
        ) : null}
        {problem ? <Text style={[styles.problem, { color: colors.negative }]}>{problem}</Text> : null}
        {!ready && !error ? <Text style={{ color: colors.muted }}>Loading stats…</Text> : null}
        {empty ? (
          <View style={styles.empty}>
            <Text accessibilityRole="header" style={[styles.emptyTitle, { color: colors.text }]}>
              {empty.title}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.muted }]}>{empty.body}</Text>
            {note ? <Text style={[styles.emptyBody, { color: colors.muted }]}>{note}</Text> : null}
            {filtered ? null : <PrimaryButton label="Add a trade" onPress={() => router.push('/trade/edit')} />}
          </View>
        ) : null}
        {stats != null && stats.closedCount > 0 ? (
          <View style={styles.results}>
            <View style={styles.grid}>
              {statsFigures(stats).map((figure) => (
                <FigureCard key={figure.label} figure={figure} />
              ))}
            </View>
            <EquityChart points={equity} />
            {note ? <Text style={[styles.note, { color: colors.muted }]}>{note}</Text> : null}
            <Text style={[styles.note, { color: colors.muted }]}>
              Average R uses closed trades with a stop.
            </Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function buildStats(
  trades: readonly Trade[],
  links: readonly { tradeId: string; tagId: string }[],
  view: { range: StatsRange; tagId: string | null; timeZone: string },
): { stats: AggregateStats; equity: EquityPoint[] } {
  const today = calendarDay(new Date().toISOString(), view.timeZone);
  const tagsByTrade = new Map<string, string[]>();
  for (const link of links) {
    const existing = tagsByTrade.get(link.tradeId);
    if (existing) {
      existing.push(link.tagId);
    } else {
      tagsByTrade.set(link.tradeId, [link.tagId]);
    }
  }
  const candidates = trades.map((trade) => {
    const closedOn = trade.closedAt == null ? null : calendarDay(trade.closedAt, view.timeZone);
    return {
      ...toCalcInput(trade, closedOn),
      closedOn,
      openedOn: calendarDay(trade.openedAt, view.timeZone),
      tagIds: tagsByTrade.get(trade.id) ?? [],
    };
  });
  const selected = selectStatsTrades(candidates, { range: view.range, tagId: view.tagId, today });
  return { stats: aggregateStats(selected), equity: equityCurve(selected) };
}

function FigureCard({ figure }: { figure: StatsFigure }) {
  const { colors } = useJournal();
  return (
    <View
      accessibilityLabel={`${figure.label}, ${figure.value}`}
      style={[
        styles.card,
        figure.wide ? styles.wide : styles.half,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}>
      <Text style={[styles.cardLabel, { color: colors.muted }]}>{figure.label}</Text>
      <Text selectable style={[styles.cardValue, { color: toneColor(figure.tone, colors) }]}>
        {figure.value}
      </Text>
    </View>
  );
}

function toneColor(tone: StatsTone, colors: Palette): string {
  switch (tone) {
    case 'positive':
      return colors.positive;
    case 'negative':
      return colors.negative;
    case 'neutral':
      return colors.text;
    case 'empty':
      return colors.muted;
    default: {
      const unexpected: never = tone;
      throw new Error(`Unknown stats tone: ${String(unexpected)}`);
    }
  }
}

function deviceTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone.length > 0 ? zone : 'UTC';
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 40,
  },
  column: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
  },
  intro: {
    fontSize: 16,
    lineHeight: 23,
    marginTop: 8,
    marginBottom: 20,
  },
  problem: {
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 12,
  },
  empty: {
    gap: 12,
    marginTop: 8,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 16,
    lineHeight: 23,
  },
  results: {
    gap: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  wide: {
    flexBasis: '100%',
  },
  half: {
    flexGrow: 1,
    flexBasis: '46%',
  },
  cardLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  cardValue: {
    fontSize: 22,
    fontWeight: '700',
  },
  note: {
    fontSize: 15,
    lineHeight: 21,
  },
});
