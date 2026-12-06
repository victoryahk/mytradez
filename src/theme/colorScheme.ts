import { Appearance, Platform } from 'react-native';

import type { ColorScheme } from './colors';

/** React Native applies this on iOS and Android. react-native-web has no setter. */
export function setNativeColorScheme(scheme: ColorScheme): void {
  if (Platform.OS === 'web' || typeof Appearance.setColorScheme !== 'function') {
    return;
  }
  Appearance.setColorScheme(scheme);
}
