import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useJournal } from '@/src/theme/JournalContext';

export default function NotFoundScreen() {
  const { colors } = useJournal();
  return (
    <>
      <Stack.Screen options={{ title: 'MyTradez', headerShown: true }} />
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.text }]}>That screen is not in the journal.</Text>
        <Link href="/" style={styles.link}>
          <Text style={[styles.linkText, { color: colors.accent }]}>Back to trades</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
  },
  link: {
    marginTop: 16,
  },
  linkText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
