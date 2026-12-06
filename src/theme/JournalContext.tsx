import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { APP_LOCK_PREFERENCE_KEY, setPreference, THEME_PREFERENCE_KEY, type OpenedJournal } from '../db';
import { setNativeColorScheme } from './colorScheme';
import { palettes, type ColorScheme, type Palette } from './colors';
import { navigationTheme } from './navigationTheme';

type JournalContextValue = {
  db: OpenedJournal['db'];
  scheme: ColorScheme;
  colors: Palette;
  navigationTheme: ReturnType<typeof navigationTheme>;
  themeError: string | null;
  setScheme: (scheme: ColorScheme) => void;
  appLock: boolean;
  setAppLock: (on: boolean) => Promise<void>;
};

const JournalContext = createContext<JournalContextValue | null>(null);

export function JournalProvider({
  initial,
  children,
}: {
  initial: OpenedJournal;
  children: ReactNode;
}) {
  const [scheme, setSchemeState] = useState<ColorScheme>(initial.scheme);
  const [themeError, setThemeError] = useState<string | null>(null);
  const [appLock, setAppLockState] = useState(initial.appLock);

  useEffect(() => {
    setNativeColorScheme(initial.scheme);
  }, [initial.scheme]);

  const setScheme = useCallback(
    (next: ColorScheme) => {
      const previous = scheme;
      setThemeError(null);
      setSchemeState(next);
      setNativeColorScheme(next);
      void setPreference(initial.db, THEME_PREFERENCE_KEY, next).catch(() => {
        setSchemeState(previous);
        setNativeColorScheme(previous);
        setThemeError('Could not save the appearance setting on this device.');
      });
    },
    [initial.db, scheme],
  );

  const setAppLock = useCallback(
    async (on: boolean) => {
      const previous = appLock;
      setAppLockState(on);
      try {
        await setPreference(initial.db, APP_LOCK_PREFERENCE_KEY, on ? 'on' : 'off');
      } catch (error) {
        setAppLockState(previous);
        throw error;
      }
    },
    [appLock, initial.db],
  );

  const value = useMemo<JournalContextValue>(
    () => ({
      db: initial.db,
      scheme,
      colors: palettes[scheme],
      navigationTheme: navigationTheme(scheme),
      themeError,
      setScheme,
      appLock,
      setAppLock,
    }),
    [appLock, initial.db, scheme, setAppLock, setScheme, themeError],
  );

  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>;
}

export function useJournal(): JournalContextValue {
  const value = useContext(JournalContext);
  if (!value) {
    throw new Error('useJournal must be used within JournalProvider');
  }
  return value;
}
