import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useJournal } from '@/src/theme/JournalContext';
import type { ColorScheme } from '@/src/theme/colors';
import { AppLockControl } from '@/src/ui/AppLockControl';
import { BackupSection } from '@/src/ui/BackupSection';
import { radioChoiceProps, radioGroupProps } from '@/src/ui/choiceState';
import { MIN_TOUCH_TARGET } from '@/src/ui/touch';

const CHOICES: { scheme: ColorScheme; label: string }[] = [
  { scheme: 'dark', label: 'Dark' },
  { scheme: 'light', label: 'Light' },
];

export default function SettingsScreen() {
  const { colors, scheme, setScheme, themeError } = useJournal();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.column}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            Settings
          </Text>
          <Text style={[styles.section, { color: colors.text }]}>Appearance</Text>
          <Text style={[styles.body, { color: colors.muted }]}>
            Dark is the default. Light is here when you want it.
          </Text>
          <View {...radioGroupProps('Appearance')} style={styles.choices}>
            {CHOICES.map((choice) => {
              const selected = choice.scheme === scheme;
              return (
                <Pressable
                  key={choice.scheme}
                  {...radioChoiceProps(selected)}
                  accessibilityLabel={choice.label}
                  onPress={() => setScheme(choice.scheme)}
                  style={({ pressed }) => [
                    styles.choice,
                    {
                      backgroundColor: selected ? colors.accent : colors.card,
                      borderColor: selected ? colors.accent : colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}>
                  <Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: '600' }}>
                    {choice.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {themeError ? <Text style={[styles.error, { color: colors.muted }]}>{themeError}</Text> : null}
          <BackupSection />
          <AppLockControl />
          <Text style={[styles.section, { color: colors.text }]}>Privacy</Text>
          <Text style={[styles.body, { color: colors.muted }]}>
            MyTradez keeps your journal in a database on this phone. It does not create an account,
            does not send trades over the network, and does not include ads or trackers. Appearance
            and the app lock setting are stored in that database. On launch, expo-updates checks
            u.expo.dev for an app update. That check does not send journal data.
          </Text>
          <Text style={[styles.body, { color: colors.muted, marginTop: 12 }]}>
            This app does not tell you what to trade.
          </Text>
        </View>
      </ScrollView>
    </View>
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
    marginBottom: 24,
  },
  section: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
  },
  choices: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    marginBottom: 28,
  },
  choice: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 18,
    minWidth: 96,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: -16,
    marginBottom: 28,
  },
});
