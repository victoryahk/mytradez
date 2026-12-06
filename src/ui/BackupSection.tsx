import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  describeBotImport,
  describeBotImportResult,
  parseBotTrades,
  planBotImport,
  type BotImportPlan,
} from '../backup/botTrades';
import { PORTABLE_FILENAME, serializePortable } from '../backup/portable';
import { parseJournalBackup, serializeJournal, tradesToCsv, type JournalBackup } from '../backup/journal';
import { loadJournal, mergeBotTrades, replaceJournal, THEME_PREFERENCE_KEY } from '../db';
import { useJournal } from '../theme/JournalContext';
import type { ColorScheme } from '../theme/colors';
import { pickTextFile, shareTextFile } from './backupFile';
import { ConfirmDialog } from './ConfirmDialog';
import { messageOf } from './message';

export function BackupSection() {
  const { db, colors, setScheme } = useJournal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<JournalBackup | null>(null);
  const [mergePlan, setMergePlan] = useState<BotImportPlan | null>(null);

  async function exportBackup() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const records = await loadJournal(db);
      const text = serializeJournal(records, new Date().toISOString());
      await shareTextFile('mytradez-backup.json', text, 'application/json');
    } catch (exportError: unknown) {
      setError(messageOf(exportError, 'The backup could not be exported.'));
    } finally {
      setBusy(false);
    }
  }

  async function exportTrades() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const records = await loadJournal(db);
      const names = new Map(records.tags.map((tag) => [tag.id, tag.name]));
      const tagNames = new Map<string, string[]>();
      for (const link of records.tradeTags) {
        const name = names.get(link.tagId);
        if (!name) {
          continue;
        }
        const existing = tagNames.get(link.tradeId);
        if (existing) {
          existing.push(name);
        } else {
          tagNames.set(link.tradeId, [name]);
        }
      }
      await shareTextFile('mytradez-trades.csv', tradesToCsv(records.trades, tagNames), 'text/csv');
    } catch (exportError: unknown) {
      setError(messageOf(exportError, 'The trades could not be exported.'));
    } finally {
      setBusy(false);
    }
  }

  async function exportForAi() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const records = await loadJournal(db);
      await shareTextFile(PORTABLE_FILENAME, serializePortable(records), 'text/plain');
    } catch (exportError: unknown) {
      setError(messageOf(exportError, 'The file could not be exported.'));
    } finally {
      setBusy(false);
    }
  }

  async function chooseBackup() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const text = await pickTextFile();
      if (text == null) {
        return;
      }
      setMergePlan(null);
      setPending(parseJournalBackup(text));
    } catch (importError: unknown) {
      setError(messageOf(importError, 'The backup could not be read.'));
    } finally {
      setBusy(false);
    }
  }

  async function chooseTrades() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const text = await pickTextFile();
      if (text == null) {
        return;
      }
      const parsed = parseBotTrades(text);
      const records = await loadJournal(db);
      const plan = planBotImport(parsed, new Set(records.trades.map((trade) => trade.id)));
      const copy = describeBotImport(plan);
      setPending(null);
      if (!copy.canConfirm) {
        setMergePlan(null);
        setNotice(copy.body);
        return;
      }
      setMergePlan(plan);
    } catch (importError: unknown) {
      setError(messageOf(importError, 'The trades could not be read.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmMerge() {
    if (!mergePlan || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await mergeBotTrades(db, mergePlan.add);
      setNotice(
        describeBotImportResult(result.added, mergePlan.skipped.length + result.skipped, mergePlan.rejected),
      );
      setMergePlan(null);
    } catch (importError: unknown) {
      setError(messageOf(importError, 'The trades could not be imported.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (!pending || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await replaceJournal(db, pending);
      setScheme(themeOf(pending));
      setPending(null);
      setNotice('Backup imported.');
    } catch (importError: unknown) {
      setError(messageOf(importError, 'The backup could not be imported.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.section}>
      <Text style={[styles.heading, { color: colors.text }]}>Backup</Text>
      <Text style={[styles.body, { color: colors.muted }]}>
        A JSON backup is the whole journal. A CSV file is the trades. Import backup replaces every trade,
        tag, rule, and setting on this device. Import trades adds rows from a mytradez.trades.v1 file or a
        mytradez.portable.v1 file and leaves the rest of the journal in place. Export for AI shares a mytradez.portable.v1 file of the trades,
        setup tags, and rules. It leaves out the app lock setting. Screenshot files stay on the device and are
        not in the file.
      </Text>
      <View style={styles.actions}>
        <BackupButton label="Export backup" disabled={busy} onPress={() => void exportBackup()} />
        <BackupButton label="Export trades" disabled={busy} onPress={() => void exportTrades()} />
        <BackupButton label="Export for AI" disabled={busy} onPress={() => void exportForAi()} />
        <BackupButton label="Import backup" disabled={busy} onPress={() => void chooseBackup()} />
        <BackupButton label="Import trades" disabled={busy} onPress={() => void chooseTrades()} />
      </View>
      {notice ? <Text style={[styles.body, { color: colors.muted }]}>{notice}</Text> : null}
      {error ? <Text style={[styles.body, { color: colors.negative }]}>{error}</Text> : null}
      {pending ? (
        <Modal transparent visible animationType="fade" onRequestClose={() => setPending(null)}>
          <View style={styles.modal}>
            <ConfirmDialog
              title="Replace this journal?"
              body="This deletes every trade, tag, rule, and setting on this device, then loads the backup."
              confirmLabel="Replace journal"
              cancelLabel="Cancel"
              onConfirm={() => void confirmImport()}
              onCancel={() => setPending(null)}
            />
          </View>
        </Modal>
      ) : null}
      {mergePlan ? (
        <MergeDialog plan={mergePlan} onCancel={() => setMergePlan(null)} onConfirm={() => void confirmMerge()} />
      ) : null}
    </View>
  );
}

function MergeDialog({
  plan,
  onConfirm,
  onCancel,
}: {
  plan: BotImportPlan;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const copy = describeBotImport(plan);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modal}>
        <ConfirmDialog
          title={copy.title}
          body={copy.body}
          confirmLabel={copy.confirmLabel}
          cancelLabel="Cancel"
          tone="neutral"
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      </View>
    </Modal>
  );
}

function themeOf(backup: JournalBackup): ColorScheme {
  const theme = backup.preferences.find((item) => item.key === THEME_PREFERENCE_KEY)?.value;
  return theme === 'light' ? 'light' : 'dark';
}

function BackupButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useJournal();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}>
      <Text style={{ color: colors.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 28,
  },
  heading: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
  },
  actions: {
    gap: 8,
    marginTop: 16,
  },
  button: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  modal: {
    flex: 1,
  },
});
