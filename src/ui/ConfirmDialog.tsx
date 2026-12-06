import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useJournal } from '../theme/JournalContext';
import type { Palette } from '../theme/colors';

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  tone = 'danger',
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  tone?: 'danger' | 'neutral';
}) {
  const { colors } = useJournal();
  const confirmColor = confirmToneColor(tone, colors);
  return (
    <View style={styles.backdrop}>
      <View
        accessibilityRole="alert"
        style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {title}
        </Text>
        <ScrollView style={styles.bodyScroll}>
          <Text style={[styles.body, { color: colors.muted }]}>{body}</Text>
        </ScrollView>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cancelLabel}
            onPress={onCancel}
            style={({ pressed }) => [
              styles.action,
              { borderColor: colors.border, backgroundColor: colors.background, opacity: pressed ? 0.8 : 1 },
            ]}>
            <Text style={{ color: colors.text, fontWeight: '600' }}>{cancelLabel}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmLabel}
            onPress={onConfirm}
            style={({ pressed }) => [
              styles.action,
              { borderColor: confirmColor, backgroundColor: confirmColor, opacity: pressed ? 0.8 : 1 },
            ]}>
            <Text style={{ color: colors.accentText, fontWeight: '600' }}>{confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function confirmToneColor(tone: 'danger' | 'neutral', colors: Palette): string {
  switch (tone) {
    case 'danger':
      return colors.negative;
    case 'neutral':
      return colors.accent;
    default: {
      const unexpected: never = tone;
      return unexpected;
    }
  }
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  bodyScroll: {
    maxHeight: 280,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  action: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
