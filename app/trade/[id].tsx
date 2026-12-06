import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { deleteTrade, getTrade, listRuleChecksForTrade, listRules, listTagsForTrade, type Rule, type Tag, type Trade } from '@/src/db';
import type { RuleMark } from '@/src/calc';
import { useJournal } from '@/src/theme/JournalContext';
import {
  formatCents,
  formatDayLabel,
  formatHold,
  formatPercent,
  formatQuantityInput,
  formatR,
  formatSignedCents,
  formatWhen,
  instrumentLabel,
  sideLabel,
} from '@/src/trades/format';
import { tradeResult } from '@/src/trades/result';
import type { OptionType } from '@/src/model';
import { ConfirmDialog } from '@/src/ui/ConfirmDialog';
import { marksFromChecks, RuleChecklist } from '@/src/ui/rules/Checklist';
import { messageOf } from '@/src/ui/message';
import { screenStyles, ScreenHeader } from '@/src/ui/screen';

export default function TradeDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = firstParam(params.id);
  const { db, colors } = useJournal();
  const router = useRouter();
  const [trade, setTrade] = useState<Trade | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [marks, setMarks] = useState<Record<string, RuleMark>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [missing, setMissing] = useState(false);

  const load = useCallback(() => {
    if (!id) {
      setMissing(true);
      return;
    }
    let cancelled = false;
    Promise.all([getTrade(db, id), listTagsForTrade(db, id), listRules(db), listRuleChecksForTrade(db, id)])
      .then(([row, attached, ruleRows, checks]) => {
        if (cancelled) {
          return;
        }
        setTrade(row);
        setTags(attached);
        setRules(ruleRows);
        setMarks(marksFromChecks(checks));
        setMissing(row == null);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(messageOf(loadError, 'This trade could not be loaded.'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [db, id]);

  useFocusEffect(load);

  async function confirmDelete() {
    if (!id) {
      return;
    }
    try {
      await deleteTrade(db, id);
      setConfirming(false);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    } catch (deleteError: unknown) {
      setConfirming(false);
      setError(messageOf(deleteError, 'This trade could not be deleted.'));
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Trade" />
      <ScrollView contentContainerStyle={screenStyles.content}>
        <View style={screenStyles.column}>
          {error ? <Text style={{ color: colors.negative, marginBottom: 12 }}>{error}</Text> : null}
          {missing ? <Text style={{ color: colors.muted }}>This trade is not in the journal.</Text> : null}
          {trade ? (
            <TradeBody
              trade={trade}
              tags={tags}
              rules={rules}
              marks={marks}
              onEdit={() => router.push(`/trade/edit?id=${trade.id}`)}
              onDuplicate={() => router.push(`/trade/edit?duplicate=${trade.id}`)}
              onDelete={() => setConfirming(true)}
            />
          ) : null}
        </View>
      </ScrollView>
      {confirming ? (
        <ConfirmDialog
          title="Delete this trade?"
          body="This removes it from the journal on this device."
          confirmLabel="Delete trade"
          cancelLabel="Keep"
          onConfirm={() => {
            void confirmDelete();
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </View>
  );
}

function TradeBody({
  trade,
  tags,
  rules,
  marks,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  trade: Trade;
  tags: readonly Tag[];
  rules: readonly Rule[];
  marks: Readonly<Record<string, RuleMark>>;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { colors } = useJournal();
  const result = tradeResult(trade);
  const open = trade.status === 'open';
  const pnl =
    result == null
      ? 'P&L could not be calculated for this trade.'
      : open || result.pnlCents == null
        ? 'Open'
        : formatSignedCents(result.pnlCents);
  const pnlPercent =
    result == null || open || result.pnlPercent == null ? (open ? 'Open' : '—') : formatPercent(result.pnlPercent);
  const hold = result?.holdMs == null ? (open ? 'Open' : '—') : formatHold(result.holdMs);
  return (
    <View>
      <Text style={[styles.symbol, { color: colors.text }]}>{trade.symbol}</Text>
      <Text style={[styles.status, { color: open ? colors.accent : colors.muted }]}>{open ? 'Open' : 'Closed'}</Text>
      <Fact label="Side" value={sideLabel(trade.side)} />
      <Fact label="Asset type" value={instrumentLabel(trade.instrument)} />
      <Fact label={trade.instrument === 'option' ? 'Contracts' : 'Quantity'} value={formatQuantityInput(trade.quantityMilli)} />
      <Fact label="Entry price" value={formatCents(trade.entryPriceCents)} />
      <Fact label="Entry time" value={formatWhen(trade.openedAt)} />
      <Fact label="Exit price" value={trade.exitPriceCents == null ? '—' : formatCents(trade.exitPriceCents)} />
      <Fact label="Exit time" value={trade.closedAt == null ? '—' : formatWhen(trade.closedAt)} />
      <Fact label="Fees" value={formatCents(trade.feesCents)} />
      <Fact label="Stop price" value={trade.stopPriceCents == null ? '—' : formatCents(trade.stopPriceCents)} />
      <Fact label="Target" value={trade.targetPriceCents == null ? '—' : formatCents(trade.targetPriceCents)} />
      {trade.instrument === 'option' ? (
        <View>
          <Fact label="Underlying" value={trade.underlying ?? '—'} />
          <Fact label="Call or put" value={optionTypeLabel(trade.optionType)} />
          <Fact label="Strike" value={trade.strikeCents == null ? '—' : formatCents(trade.strikeCents)} />
          <Fact label="Expiration" value={trade.expiration == null ? '—' : formatDayLabel(trade.expiration)} />
        </View>
      ) : null}
      <Fact label="Notes" value={trade.notes.trim().length > 0 ? trade.notes : '—'} />
      <Text style={[styles.factLabel, { color: colors.muted }]}>Screenshot</Text>
      {trade.screenshotPath ? (
        <Image
          accessibilityLabel="Screenshot"
          source={{ uri: trade.screenshotPath }}
          style={[styles.preview, { backgroundColor: colors.card }]}
        />
      ) : (
        <Text style={[styles.factValue, { color: colors.text }]}>—</Text>
      )}
      <Text style={[styles.factLabel, { color: colors.muted }]}>Tags</Text>
      {tags.length === 0 ? (
        <Text style={[styles.factValue, { color: colors.text }]}>—</Text>
      ) : (
        <View style={styles.tags}>
          {tags.map((tag) => (
            <View key={tag.id} style={[styles.tag, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <View style={[styles.swatch, { backgroundColor: tag.color }]} />
              <Text style={{ color: colors.text }}>
                {tag.name}
                {tag.archived ? ' (archived)' : ''}
              </Text>
            </View>
          ))}
        </View>
      )}
      <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>
        Result
      </Text>
      {result == null ? <Text style={{ color: colors.negative }}>{pnl}</Text> : null}
      {result != null ? <Fact label="P&L" value={pnl} /> : null}
      {result != null ? <Fact label="P&L %" value={pnlPercent} /> : null}
      {trade.stopPriceCents != null ? (
        <Fact label="R" value={result?.rMultiple == null ? '—' : formatR(result.rMultiple)} />
      ) : null}
      <Fact label="Hold time" value={hold} />
      <View style={{ marginTop: 20 }}>
        <RuleChecklist rules={rules} marks={marks} />
      </View>
      <View style={styles.actions}>
        <Action label="Edit" onPress={onEdit} />
        <Action label="Duplicate" onPress={onDuplicate} />
        <Action label="Delete" onPress={onDelete} danger />
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const { colors } = useJournal();
  return (
    <View style={styles.fact}>
      <Text style={[styles.factLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.factValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

function Action({ label, onPress, danger = false }: { label: string; onPress: () => void; danger?: boolean }) {
  const { colors } = useJournal();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: danger ? colors.negative : colors.card,
          borderColor: danger ? colors.negative : colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <Text style={{ color: danger ? colors.accentText : colors.text, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

function optionTypeLabel(value: OptionType | null): string {
  switch (value) {
    case 'call':
      return 'Call';
    case 'put':
      return 'Put';
    case null:
      return '—';
    default: {
      const unexpected: never = value;
      return String(unexpected);
    }
  }
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  symbol: {
    fontSize: 32,
    fontWeight: '700',
  },
  status: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 16,
  },
  fact: {
    marginBottom: 12,
  },
  factLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  factValue: {
    fontSize: 16,
    lineHeight: 22,
  },
  preview: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    marginBottom: 12,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  section: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 20,
  },
  action: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
