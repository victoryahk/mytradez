import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { journalLocked, shouldRelock, unlockMessage } from '../lock/policy';
import { useJournal } from '../theme/JournalContext';
import { confirmDeviceOwner, lockAvailable } from './deviceLock';

export function LockGate({ children }: { children: ReactNode }) {
  const { appLock } = useJournal();
  const [available, setAvailable] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const wasEnabled = useRef(appLock);

  useEffect(() => {
    if (appLock && !wasEnabled.current) {
      setUnlocked(true);
    }
    wasEnabled.current = appLock;
  }, [appLock]);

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
    const subscription = AppState.addEventListener('change', (next) => {
      if (shouldRelock(next)) {
        setUnlocked(false);
      }
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  if (journalLocked({ enabled: appLock, available, unlocked })) {
    return <LockScreen onUnlocked={() => setUnlocked(true)} />;
  }
  return children;
}

function LockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const { colors } = useJournal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function unlock() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await confirmDeviceOwner();
      if (result.ok) {
        onUnlocked();
        return;
      }
      setError(unlockMessage(result.error));
    } catch {
      setError('The journal stays locked.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        MyTradez
      </Text>
      <Text style={[styles.body, { color: colors.muted }]}>The journal is locked.</Text>
      {error ? <Text style={[styles.error, { color: colors.negative }]}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={error ? 'Try again' : 'Unlock'}
        disabled={busy}
        onPress={() => void unlock()}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.accent, opacity: busy ? 0.5 : pressed ? 0.85 : 1 },
        ]}>
        <Text style={[styles.buttonLabel, { color: colors.accentText }]}>{error ? 'Try again' : 'Unlock'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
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
  error: {
    fontSize: 16,
    lineHeight: 22,
    marginTop: 12,
  },
  button: {
    alignSelf: 'flex-start',
    marginTop: 24,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
});
