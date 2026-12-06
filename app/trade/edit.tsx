import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import {
  clearTradeRuleCheck,
  getTrade,
  insertTrade,
  listRuleChecksForTrade,
  listRules,
  listTags,
  listTagsForTrade,
  setTradeRuleCheck,
  setTradeTags,
  updateTrade,
  type Rule,
  type Tag,
} from '@/src/db';
import type { RuleMark } from '@/src/calc';
import { useJournal } from '@/src/theme/JournalContext';
import {
  plainTradeError,
  tradeToForm,
  validateTradeForm,
  type TradeFormErrors,
  type TradeFormValues,
} from '@/src/trades/form';
import { prefillTradeLink, tradeLinkKey, tradeLinkQueryFromParams, type TradeLinkQuery } from '@/src/trades/link';
import { pickLocalScreenshot } from '@/src/trades/screenshot';
import { messageOf } from '@/src/ui/message';
import { createSingleFlight } from '@/src/ui/singleFlight';
import { screenStyles, ScreenHeader } from '@/src/ui/screen';
import { marksFromChecks, RuleChecklist } from '@/src/ui/rules/Checklist';
import { TradeForm } from '@/src/ui/trade/TradeForm';

export default function TradeEditScreen() {
  const params = useLocalSearchParams<{
    id?: string | string[];
    duplicate?: string | string[];
    ticker?: string | string[];
    side?: string | string[];
    qty?: string | string[];
    entry?: string | string[];
    date?: string | string[];
    exit?: string | string[];
    tags?: string | string[];
  }>();
  const tradeId = firstParam(params.id);
  const duplicateId = tradeId ? undefined : firstParam(params.duplicate);
  const ticker = firstParam(params.ticker);
  const side = firstParam(params.side);
  const qty = firstParam(params.qty);
  const entry = firstParam(params.entry);
  const date = firstParam(params.date);
  const exit = firstParam(params.exit);
  const tags = Array.isArray(params.tags) ? params.tags.join(',') : params.tags;
  const link = useMemo(() => {
    if (tradeId || duplicateId) {
      return undefined;
    }
    return tradeLinkQueryFromParams({ ticker, side, qty, entry, date, exit, tags });
  }, [date, duplicateId, entry, exit, qty, side, tags, ticker, tradeId]);
  return (
    <TradeEditor
      key={tradeId ?? duplicateId ?? tradeLinkKey(link)}
      tradeId={tradeId}
      duplicateId={duplicateId}
      link={link}
    />
  );
}

function TradeEditor({
  tradeId,
  duplicateId,
  link,
}: {
  tradeId: string | undefined;
  duplicateId: string | undefined;
  link: TradeLinkQuery | undefined;
}) {
  const sourceId = tradeId ?? duplicateId;
  const { db, colors } = useJournal();
  const router = useRouter();
  const [values, setValues] = useState<TradeFormValues | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [marks, setMarks] = useState<Record<string, RuleMark>>({});
  const [errors, setErrors] = useState<TradeFormErrors>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | undefined>(tradeId);
  const saveGate = useRef(createSingleFlight()).current;
  const linkTagsApplied = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([listTags(db), listRules(db)])
        .then(([tagRows, ruleRows]) => {
          if (!cancelled) {
            setTags(tagRows);
            setRules(ruleRows);
            if (!sourceId && link && !linkTagsApplied.current) {
              linkTagsApplied.current = true;
              setValues((current) => withLinkTags(current, link, tagRows));
            }
          }
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setLoadError(messageOf(error, 'Tags could not be loaded.'));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [db, link, sourceId]),
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      if (!sourceId) {
        setValues((current) => current ?? prefillTradeLink(link, []));
        setLoadError(null);
        return () => {
          cancelled = true;
        };
      }
      Promise.all([getTrade(db, sourceId), listTagsForTrade(db, sourceId), listRuleChecksForTrade(db, sourceId)])
        .then(([trade, attached, checks]) => {
          if (cancelled) {
            return;
          }
          if (!trade) {
            setLoadError('This trade is not in the journal.');
            return;
          }
          setValues((current) => current ?? tradeToForm(trade, attached.map((tag) => tag.id)));
          setMarks((current) => (Object.keys(current).length === 0 ? marksFromChecks(checks) : current));
          setLoadError(null);
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setLoadError(messageOf(error, 'This trade could not be loaded.'));
          }
        });
      return () => {
        cancelled = true;
      };
    }, [db, link, sourceId]),
  );

  async function onPickScreenshot() {
    if (!values) {
      return;
    }
    try {
      const path = await pickLocalScreenshot();
      if (path) {
        setValues({ ...values, screenshotPath: path });
        setErrors((current) => ({ ...current, screenshotPath: undefined }));
      }
    } catch (error: unknown) {
      setErrors((current) => ({
        ...current,
        screenshotPath: messageOf(error, 'Could not store the screenshot on this device.'),
      }));
    }
  }

  async function onSubmit() {
    if (!values || !saveGate.enter()) {
      return;
    }
    const result = validateTradeForm(values);
    if (!result.ok) {
      saveGate.leave();
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const saved = savedId
        ? await updateTrade(db, savedId, result.value.trade)
        : await insertTrade(db, result.value.trade);
      setSavedId(saved.id);
      await setTradeTags(db, saved.id, result.value.tagIds);
      await saveRuleMarks(db, saved.id, rules, marks);
      if (tradeId) {
        router.back();
      } else {
        router.replace(`/trade/${saved.id}`);
      }
    } catch (error: unknown) {
      console.error(error);
      const copy = plainTradeError(error);
      setErrors({ form: copy.message, formDetail: copy.detail });
    } finally {
      saveGate.leave();
      setSaving(false);
    }
  }

  const title = tradeId ? 'Edit trade' : duplicateId ? 'Duplicate trade' : 'New trade';
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={title} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={screenStyles.content}>
          <View style={screenStyles.column}>
            {loadError ? <Text style={{ color: colors.negative, marginBottom: 12 }}>{loadError}</Text> : null}
            {values ? (
              <>
              <TradeForm
                values={values}
                errors={errors}
                tags={tags}
                saving={saving}
                submitLabel={tradeId ? 'Save changes' : 'Save trade'}
                onChange={(next) => {
                  setValues(next);
                  setErrors({});
                }}
                onPickScreenshot={() => {
                  void onPickScreenshot();
                }}
                onSubmit={() => {
                  void onSubmit();
                }}
                onManageTags={() => router.push('/tags')}
              >
                <RuleChecklist
                  rules={rules}
                  marks={marks}
                  onChange={(ruleId, mark) => setMarks((current) => ({ ...current, [ruleId]: mark }))}
                  onManage={() => router.push('/rules')}
                />
              </TradeForm>
              </>
            ) : loadError ? null : (
              <Text style={{ color: colors.muted }}>Loading trade…</Text>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function withLinkTags(
  current: TradeFormValues | null,
  link: TradeLinkQuery,
  tags: readonly { id: string; name: string }[],
): TradeFormValues | null {
  const filled = prefillTradeLink(link, tags);
  if (!current) {
    return filled;
  }
  if (filled.tagIds.length === 0) {
    return current;
  }
  return { ...current, tagIds: filled.tagIds };
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function saveRuleMarks(
  db: Parameters<typeof setTradeRuleCheck>[0],
  tradeId: string,
  rules: readonly Rule[],
  marks: Readonly<Record<string, RuleMark>>,
): Promise<void> {
  const visible = rules.filter((rule) => rule.active || marks[rule.id] != null);
  for (const rule of visible) {
    const mark = marks[rule.id] ?? 'unset';
    switch (mark) {
      case 'unset':
        await clearTradeRuleCheck(db, tradeId, rule.id);
        break;
      case 'followed':
        await setTradeRuleCheck(db, tradeId, rule.id, true);
        break;
      case 'broken':
        await setTradeRuleCheck(db, tradeId, rule.id, false);
        break;
      default: {
        const unexpected: never = mark;
        throw new Error(`Unknown rule mark: ${String(unexpected)}`);
      }
    }
  }
}
