import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  archiveTag,
  DEFAULT_TAG_COLOR,
  insertTag,
  listTags,
  recolorTag,
  renameTag,
  TAG_COLORS,
  type Tag,
} from '@/src/db';
import { useJournal } from '@/src/theme/JournalContext';
import { ConfirmDialog } from '@/src/ui/ConfirmDialog';
import { messageOf } from '@/src/ui/message';
import { screenStyles, ScreenHeader } from '@/src/ui/screen';
import { colorSwatchTarget } from '@/src/ui/touch';
import { FieldError, PrimaryButton } from '@/src/ui/trade/fields';

export default function TagsScreen() {
  const { db, colors } = useJournal();
  const [tags, setTags] = useState<Tag[] | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(DEFAULT_TAG_COLOR);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [pendingArchive, setPendingArchive] = useState<Tag | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    let cancelled = false;
    listTags(db)
      .then((rows) => {
        if (!cancelled) {
          setTags(rows);
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(messageOf(loadError, 'Tags could not be loaded.'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  useFocusEffect(reload);

  async function addTag() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await insertTag(db, name, color);
      setName('');
      setColor(DEFAULT_TAG_COLOR);
      reload();
    } catch (addError: unknown) {
      setError(messageOf(addError, 'The tag could not be added.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveRename() {
    if (!editing || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await renameTag(db, editing.id, editing.name);
      setEditing(null);
      reload();
    } catch (renameError: unknown) {
      setError(messageOf(renameError, 'The tag could not be renamed.'));
    } finally {
      setBusy(false);
    }
  }

  async function chooseColor(tag: Tag, next: string) {
    setError(null);
    try {
      await recolorTag(db, tag.id, next);
      reload();
    } catch (colorError: unknown) {
      setError(messageOf(colorError, 'The tag color could not be saved.'));
    }
  }

  async function confirmArchive() {
    if (!pendingArchive) {
      return;
    }
    setError(null);
    try {
      await archiveTag(db, pendingArchive.id);
      setPendingArchive(null);
      reload();
    } catch (archiveError: unknown) {
      setPendingArchive(null);
      setError(messageOf(archiveError, 'The tag could not be archived.'));
    }
  }

  const active = tags?.filter((tag) => !tag.archived) ?? [];
  const archived = tags?.filter((tag) => tag.archived) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Tags" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={screenStyles.content}>
        <View style={screenStyles.column}>
          <Text style={[styles.lead, { color: colors.muted }]}>
            Tags stay on this device. Archiving hides a tag from the picker and leaves it on trades that already use it.
          </Text>
          {error ? <FieldError message={error} /> : null}
          <Text style={[styles.label, { color: colors.text }]}>New tag</Text>
          <TextInput
            accessibilityLabel="New tag name"
            value={name}
            onChangeText={setName}
            placeholder="Name"
            placeholderTextColor={colors.muted}
            autoCorrect={false}
            style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
          />
          <ColorChoices selected={color} onSelect={setColor} />
          <PrimaryButton label={busy ? 'Saving…' : 'Add tag'} onPress={() => void addTag()} disabled={busy} />
          <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>
            Active
          </Text>
          {tags != null && active.length === 0 ? (
            <Text style={{ color: colors.muted }}>No tags yet.</Text>
          ) : null}
          {active.map((tag) => (
            <TagRow
              key={tag.id}
              tag={tag}
              editing={editing?.id === tag.id ? editing.name : null}
              onEdit={() => setEditing({ id: tag.id, name: tag.name })}
              onEditName={(next) => setEditing({ id: tag.id, name: next })}
              onCancel={() => setEditing(null)}
              onSave={() => void saveRename()}
              onColor={(next) => void chooseColor(tag, next)}
              onArchive={() => setPendingArchive(tag)}
            />
          ))}
          {archived.length > 0 ? (
            <View>
              <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>
                Archived
              </Text>
              {archived.map((tag) => (
                <TagRow
                  key={tag.id}
                  tag={tag}
                  editing={editing?.id === tag.id ? editing.name : null}
                  onEdit={() => setEditing({ id: tag.id, name: tag.name })}
                  onEditName={(next) => setEditing({ id: tag.id, name: next })}
                  onCancel={() => setEditing(null)}
                  onSave={() => void saveRename()}
                  onColor={(next) => void chooseColor(tag, next)}
                />
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
      {pendingArchive ? (
        <ConfirmDialog
          title={`Archive ${pendingArchive.name}?`}
          body="It stays on trades that already use it and leaves the picker."
          confirmLabel="Archive tag"
          cancelLabel="Keep"
          onConfirm={() => void confirmArchive()}
          onCancel={() => setPendingArchive(null)}
        />
      ) : null}
    </View>
  );
}

function TagRow({
  tag,
  editing,
  onEdit,
  onEditName,
  onCancel,
  onSave,
  onColor,
  onArchive,
}: {
  tag: Tag;
  editing: string | null;
  onEdit: () => void;
  onEditName: (name: string) => void;
  onCancel: () => void;
  onSave: () => void;
  onColor: (color: string) => void;
  onArchive?: () => void;
}) {
  const { colors } = useJournal();
  return (
    <View style={[styles.tag, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.tagTitle}>
        <View style={[styles.swatch, { backgroundColor: tag.color }]} />
        {editing == null ? (
          <Text style={[styles.tagName, { color: colors.text }]}>{tag.name}</Text>
        ) : (
          <TextInput
            accessibilityLabel={`Rename ${tag.name}`}
            value={editing}
            onChangeText={onEditName}
            autoCorrect={false}
            style={[styles.input, styles.rename, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />
        )}
      </View>
      <ColorChoices selected={tag.color} onSelect={onColor} />
      <View style={styles.rowActions}>
        {editing == null ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${tag.name}`} onPress={onEdit} style={styles.textButton}>
            <Text style={{ color: colors.accent, fontWeight: '600' }}>Rename</Text>
          </Pressable>
        ) : (
          <View style={styles.rowActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Save name" onPress={onSave} style={styles.textButton}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>Save name</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel rename" onPress={onCancel} style={styles.textButton}>
              <Text style={{ color: colors.muted, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
          </View>
        )}
        {onArchive ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Archive ${tag.name}`} onPress={onArchive} style={styles.textButton}>
            <Text style={{ color: colors.negative, fontWeight: '600' }}>Archive</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function ColorChoices({ selected, onSelect }: { selected: string; onSelect: (color: string) => void }) {
  const { colors } = useJournal();
  return (
    <View style={styles.colors}>
      {TAG_COLORS.map((swatch) => {
        const chosen = swatch.toUpperCase() === selected.toUpperCase();
        return (
          <Pressable
            key={swatch}
            accessibilityRole="button"
            accessibilityLabel={`Color ${swatch}`}
            accessibilityState={{ selected: chosen }}
            onPress={() => onSelect(swatch)}
            style={[
              styles.color,
              { backgroundColor: swatch, borderColor: chosen ? colors.text : 'transparent' },
            ]}
          />
        );
      })}
    </View>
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
  tag: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  tagTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  tagName: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  rename: {
    flex: 1,
    marginBottom: 0,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  colors: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  color: colorSwatchTarget,
  rowActions: {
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
