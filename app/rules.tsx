import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { archiveRule, insertRule, listRules, reorderRules, updateRule, type Rule } from '@/src/db';
import { useJournal } from '@/src/theme/JournalContext';
import { ConfirmDialog } from '@/src/ui/ConfirmDialog';
import { messageOf } from '@/src/ui/message';
import { screenStyles, ScreenHeader } from '@/src/ui/screen';
import { FieldError, PrimaryButton } from '@/src/ui/trade/fields';

export default function RulesScreen() {
  const { db, colors } = useJournal();
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [pendingArchive, setPendingArchive] = useState<Rule | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    let cancelled = false;
    listRules(db)
      .then((rows) => {
        if (!cancelled) {
          setRules(rows);
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(messageOf(loadError, 'Rules could not be loaded.'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  useFocusEffect(reload);

  async function addRule() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await insertRule(db, { name, description: '', active: true });
      setName('');
      reload();
    } catch (addError: unknown) {
      setError(messageOf(addError, 'The rule could not be added.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveRename() {
    if (!editing || busy) {
      return;
    }
    const current = rules?.find((rule) => rule.id === editing.id);
    if (!current) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateRule(db, editing.id, {
        name: editing.name,
        description: current.description,
        active: current.active,
      });
      setEditing(null);
      reload();
    } catch (renameError: unknown) {
      setError(messageOf(renameError, 'The rule could not be renamed.'));
    } finally {
      setBusy(false);
    }
  }

  async function move(rule: Rule, direction: -1 | 1) {
    if (!rules) {
      return;
    }
    const active = rules.filter((item) => item.active);
    const index = active.findIndex((item) => item.id === rule.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= active.length) {
      return;
    }
    const next = [...active];
    const swapped = next[index];
    const neighbor = next[target];
    if (!swapped || !neighbor) {
      return;
    }
    next[index] = neighbor;
    next[target] = swapped;
    const archived = rules.filter((item) => !item.active);
    setError(null);
    try {
      await reorderRules(db, [...next, ...archived].map((item) => item.id));
      reload();
    } catch (moveError: unknown) {
      setError(messageOf(moveError, 'The rules could not be reordered.'));
    }
  }

  async function confirmArchive() {
    if (!pendingArchive) {
      return;
    }
    setError(null);
    try {
      await archiveRule(db, pendingArchive.id);
      setPendingArchive(null);
      reload();
    } catch (archiveError: unknown) {
      setPendingArchive(null);
      setError(messageOf(archiveError, 'The rule could not be archived.'));
    }
  }

  const active = rules?.filter((rule) => rule.active) ?? [];
  const archived = rules?.filter((rule) => !rule.active) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Rules" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={screenStyles.content}>
        <View style={screenStyles.column}>
          <Text style={[styles.lead, { color: colors.muted }]}>
            Rules stay on this device. Archiving hides a rule from new checklists and leaves marks already on a trade.
          </Text>
          {error ? <FieldError message={error} /> : null}
          <Text style={[styles.label, { color: colors.text }]}>New rule</Text>
          <TextInput
            accessibilityLabel="New rule name"
            value={name}
            onChangeText={setName}
            placeholder="Name"
            placeholderTextColor={colors.muted}
            autoCorrect={false}
            style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
          />
          <PrimaryButton label={busy ? 'Saving…' : 'Add rule'} onPress={() => void addRule()} disabled={busy} />
          <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>
            Active
          </Text>
          {rules != null && active.length === 0 ? <Text style={{ color: colors.muted }}>No rules yet.</Text> : null}
          {active.map((rule, index) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              editing={editing?.id === rule.id ? editing.name : null}
              canMoveUp={index > 0}
              canMoveDown={index < active.length - 1}
              onEdit={() => setEditing({ id: rule.id, name: rule.name })}
              onEditName={(next) => setEditing({ id: rule.id, name: next })}
              onSave={() => void saveRename()}
              onCancel={() => setEditing(null)}
              onUp={() => void move(rule, -1)}
              onDown={() => void move(rule, 1)}
              onArchive={() => setPendingArchive(rule)}
            />
          ))}
          {archived.length > 0 ? (
            <View>
              <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>
                Archived
              </Text>
              {archived.map((rule) => (
                <RuleRow
                  key={rule.id}
                  rule={rule}
                  editing={editing?.id === rule.id ? editing.name : null}
                  canMoveUp={false}
                  canMoveDown={false}
                  onEdit={() => setEditing({ id: rule.id, name: rule.name })}
                  onEditName={(next) => setEditing({ id: rule.id, name: next })}
                  onSave={() => void saveRename()}
                  onCancel={() => setEditing(null)}
                />
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
      {pendingArchive ? (
        <ConfirmDialog
          title={`Archive ${pendingArchive.name}?`}
          body="It leaves the checklist for new ratings and stays on trades that already marked it."
          confirmLabel="Archive rule"
          cancelLabel="Keep"
          onConfirm={() => void confirmArchive()}
          onCancel={() => setPendingArchive(null)}
        />
      ) : null}
    </View>
  );
}

function RuleRow({
  rule,
  editing,
  canMoveUp,
  canMoveDown,
  onEdit,
  onEditName,
  onSave,
  onCancel,
  onUp,
  onDown,
  onArchive,
}: {
  rule: Rule;
  editing: string | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onEdit: () => void;
  onEditName: (name: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onUp?: () => void;
  onDown?: () => void;
  onArchive?: () => void;
}) {
  const { colors } = useJournal();
  return (
    <View style={[styles.rule, { borderColor: colors.border, backgroundColor: colors.card }]}>
      {editing == null ? (
        <Text style={[styles.name, { color: colors.text }]}>{rule.name}</Text>
      ) : (
        <TextInput
          accessibilityLabel={`Rename ${rule.name}`}
          value={editing}
          onChangeText={onEditName}
          autoCorrect={false}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
        />
      )}
      <View style={styles.actions}>
        {editing == null ? (
          <TextButton label={`Rename ${rule.name}`} text="Rename" onPress={onEdit} />
        ) : (
          <View style={styles.actions}>
            <TextButton label="Save name" text="Save name" onPress={onSave} />
            <TextButton label="Cancel rename" text="Cancel" onPress={onCancel} />
          </View>
        )}
        {canMoveUp && onUp ? <TextButton label={`Move ${rule.name} up`} text="Move up" onPress={onUp} /> : null}
        {canMoveDown && onDown ? <TextButton label={`Move ${rule.name} down`} text="Move down" onPress={onDown} /> : null}
        {onArchive ? <TextButton label={`Archive ${rule.name}`} text="Archive" onPress={onArchive} danger /> : null}
      </View>
    </View>
  );
}

function TextButton({
  label,
  text,
  onPress,
  danger = false,
}: {
  label: string;
  text: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const { colors } = useJournal();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.textButton}>
      <Text style={{ color: danger ? colors.negative : colors.accent, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lead: {
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 16,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    marginBottom: 12,
  },
  section: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 28,
    marginBottom: 12,
  },
  rule: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    alignItems: 'center',
  },
  textButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
});
