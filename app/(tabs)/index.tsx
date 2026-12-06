import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { listTrades, type Trade } from '@/src/db';
import { useJournal } from '@/src/theme/JournalContext';
import { formatSignedCents, formatWhen, instrumentLabel, sideLabel, tradeRowLabel } from '@/src/trades/format';
import { tradeResult } from '@/src/trades/result';
import { messageOf } from '@/src/ui/message';
import { PrimaryButton } from '@/src/ui/trade/fields';

export default function TradesScreen() {
  const { db, colors } = useJournal();
  const router = useRouter();
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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
            setError(messageOf(loadError, 'Trades could not be loaded.'));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.toolbar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Manage rules"
          onPress={() => router.push('/rules')}
          style={({ pressed }) => [styles.tool, { borderColor: colors.border, opacity: pressed ? 0.8 : 1 }]}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>Rules</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Manage tags"
          onPress={() => router.push('/tags')}
          style={({ pressed }) => [styles.tool, { borderColor: colors.border, opacity: pressed ? 0.8 : 1 }]}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>Tags</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add trade"
          onPress={() => router.push('/trade/edit')}
          style={({ pressed }) => [
            styles.tool,
            { backgroundColor: colors.accent, borderColor: colors.accent, opacity: pressed ? 0.85 : 1 },
          ]}>
          <Text style={{ color: colors.accentText, fontWeight: '700' }}>Add trade</Text>
        </Pressable>
      </View>
      {error ? <Text style={[styles.message, { color: colors.negative }]}>{error}</Text> : null}
      {trades == null && !error ? <Text style={[styles.message, { color: colors.muted }]}>Loading trades…</Text> : null}
      {trades != null && trades.length === 0 ? (
        <View style={styles.empty}>
          <Text accessibilityRole="header" style={[styles.emptyTitle, { color: colors.text }]}>
            No trades yet
          </Text>
          <Text style={[styles.emptyBody, { color: colors.muted }]}>
            Trades you add stay on this device.
          </Text>
          <PrimaryButton label="Add a trade" onPress={() => router.push('/trade/edit')} />
        </View>
      ) : null}
      {trades != null && trades.length > 0 ? (
        <FlatList
          data={trades}
          keyExtractor={(trade) => trade.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => <TradeRow trade={item} onPress={() => router.push(`/trade/${item.id}`)} />}
        />
      ) : null}
    </View>
  );
}

function TradeRow({ trade, onPress }: { trade: Trade; onPress: () => void }) {
  const { colors } = useJournal();
  const result = tradeResult(trade);
  const open = trade.status === 'open';
  const pnl = open || result == null || result.pnlCents == null ? '—' : formatSignedCents(result.pnlCents);
  const spokenPnl = pnl === '—' ? 'Open' : pnl;
  const pnlColor =
    open || result == null || result.pnlCents == null
      ? colors.muted
      : result.pnlCents > 0
        ? colors.positive
        : result.pnlCents < 0
          ? colors.negative
          : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tradeRowLabel(
        trade.symbol,
        sideLabel(trade.side),
        open ? 'open' : 'closed',
        spokenPnl,
      )}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
      ]}>
      <View style={styles.rowTop}>
        <Text style={[styles.symbol, { color: colors.text }]}>{trade.symbol}</Text>
        <Text style={[styles.pnl, { color: pnlColor }]}>{pnl}</Text>
      </View>
      <Text style={[styles.meta, { color: colors.muted }]}>
        {sideLabel(trade.side)} · {instrumentLabel(trade.instrument)} · {formatWhen(trade.openedAt)}
      </Text>
      <Text style={[styles.status, { color: open ? colors.accent : colors.muted }]}>{open ? 'Open' : 'Closed'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  tool: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    paddingHorizontal: 24,
    paddingTop: 16,
    fontSize: 16,
  },
  empty: {
    paddingHorizontal: 24,
    paddingTop: 36,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  emptyTitle: {
    fontSize: 28,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 8,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  row: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
  },
  symbol: {
    fontSize: 20,
    fontWeight: '700',
  },
  pnl: {
    fontSize: 18,
    fontWeight: '700',
  },
  meta: {
    fontSize: 14,
    marginTop: 4,
  },
  status: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
