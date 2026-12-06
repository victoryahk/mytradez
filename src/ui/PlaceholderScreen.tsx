import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useJournal } from '../theme/JournalContext';

export function PlaceholderScreen({ title, body }: { title: string; body: string }) {
  const { colors } = useJournal();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}>
      <View style={styles.column}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {title}
        </Text>
        <Text style={[styles.body, { color: colors.muted }]}>{body}</Text>
      </View>
    </ScrollView>
  );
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
    marginBottom: 12,
  },
  body: {
    fontSize: 17,
    lineHeight: 24,
  },
});
