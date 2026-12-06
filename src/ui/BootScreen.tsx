import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palettes } from '../theme/colors';

type BootScreenProps = {
  title?: string;
  body: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function BootScreen({ title = 'MyTradez', body, detail, actionLabel, onAction }: BootScreenProps) {
  const colors = palettes.dark;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.column}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.body, { color: colors.muted }]}>{body}</Text>
        {detail ? <Text style={[styles.detail, { color: colors.muted }]}>{detail}</Text> : null}
        {actionLabel && onAction ? (
          <Pressable
            accessibilityRole="button"
            onPress={onAction}
            style={({ pressed }) => [
              styles.action,
              { backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 },
            ]}>
            <Text style={[styles.actionLabel, { color: colors.accentText }]}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  column: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 12,
  },
  body: {
    fontSize: 17,
    lineHeight: 24,
  },
  detail: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
  },
  action: {
    alignSelf: 'flex-start',
    marginTop: 24,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  actionLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
});
