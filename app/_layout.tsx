import 'react-native-reanimated';

import { Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openJournal, type OpenedJournal } from '@/src/db';
import { setNativeColorScheme } from '@/src/theme/colorScheme';
import { JournalProvider, useJournal } from '@/src/theme/JournalContext';
import { BootScreen } from '@/src/ui/BootScreen';
import { LockGate } from '@/src/ui/LockGate';
import { journalOpenCopy } from '@/src/ui/journalOpen';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
setNativeColorScheme('dark');

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <BootScreen
        body="This screen hit a problem."
        detail={error.message}
        actionLabel="Try again"
        onAction={() => {
          void retry();
        }}
      />
    </SafeAreaProvider>
  );
}

export const unstable_settings = {
  anchor: '(tabs)',
};

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; opened: OpenedJournal }
  | { status: 'error'; body: string; detail?: string };

export default function RootLayout() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    openJournal()
      .then((opened) => {
        if (!cancelled) {
          setState({ status: 'ready', opened });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', ...journalOpenCopy(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (state.status !== 'loading') {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [state.status]);

  return (
    <SafeAreaProvider>
      {state.status === 'loading' ? <BootScreen body="Opening your journal…" /> : null}
      {state.status === 'error' ? (
        <BootScreen
          body={state.body}
          detail={state.detail}
          actionLabel="Try again"
          onAction={() => {
            setState({ status: 'loading' });
            setAttempt((value) => value + 1);
          }}
        />
      ) : null}
      {state.status === 'ready' ? (
        <JournalProvider initial={state.opened}>
          <ThemedStack />
        </JournalProvider>
      ) : null}
    </SafeAreaProvider>
  );
}

function ThemedStack() {
  const { navigationTheme, scheme } = useJournal();
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <LockGate>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      </LockGate>
    </ThemeProvider>
  );
}
