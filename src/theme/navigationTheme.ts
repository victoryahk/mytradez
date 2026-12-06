import { DarkTheme, DefaultTheme } from 'expo-router';

import { palettes, type ColorScheme } from './colors';

export function navigationTheme(scheme: ColorScheme) {
  const colors = palettes[scheme];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: scheme === 'dark',
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.card,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };
}
