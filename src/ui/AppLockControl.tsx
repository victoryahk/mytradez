import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { unlockMessage } from '../lock/policy';
import { useJournal } from '../theme/JournalContext';
import { radioChoiceProps, radioGroupProps } from './choiceState';
import { confirmDeviceOwner, lockAvailable } from './deviceLock';
import { MIN_TOUCH_TARGET } from './touch';

const CHOICES = [
  { on: false, label: 'Off' },
  { on: true, label: 'On' },
] as const;

export function AppLockControl() {
  const { colors, appLock, setAppLock } = useJournal();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    lockAvailable()
      .then((next) => {
        if (!cancelled) {
          setAvailable(next);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAvailable(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function choose(on: boolean) {
    if (busy || on === appLock) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const canAsk = available ?? (await lockAvailable());
      if (on && !canAsk) {
        return;
      }
      if (canAsk) {
        const result = await confirmDeviceOwner();
        if (!result.ok) {
          setError(unlockMessage(result.error));
          return;
        }
      }
      await setAppLock(on);
    } catch {
      setError('Could not save app lock on this device.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.section}>
      <Text style={[styles.heading, { color: colors.text }]}>App lock</Text>
      <Text style={[styles.body, { color: colors.muted }]}>
        Off until you turn it on. It uses Face ID, a fingerprint, or the device passcode on this phone.
      </Text>
      <View {...radioGroupProps('App lock')} style={styles.choices}>
        {CHOICES.map((choice) => {
          const selected = choice.on === appLock;
          return (
            <Pressable
              key={choice.label}
              {...radioChoiceProps(selected)}
              accessibilityLabel={choice.label}
              accessibilityState={{ ...radioChoiceProps(selected).accessibilityState, disabled: busy }}
              disabled={busy}
              onPress={() => void choose(choice.on)}
              style={({ pressed }) => [
                styles.choice,
                {
                  backgroundColor: selected ? colors.accent : colors.card,
                  borderColor: selected ? colors.accent : colors.border,
                  opacity: busy ? 0.5 : pressed ? 0.8 : 1,
                },
              ]}>
              <Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: '600' }}>
                {choice.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {available === false ? (
        <Text style={[styles.note, { color: colors.muted }]}>This device cannot ask for a screen lock.</Text>
      ) : null}
      {error ? <Text style={[styles.note, { color: colors.negative }]}>{error}</Text> : null}
    </View>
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
  choices: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  choice: {
    borderWidth: 1,
    borderRadius: 12,
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
  },
});
