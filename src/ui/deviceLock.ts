import * as LocalAuthentication from 'expo-local-authentication';
import type { LocalAuthenticationError } from 'expo-local-authentication';

export async function lockAvailable(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

export async function confirmDeviceOwner(): Promise<{ ok: true } | { ok: false; error: LocalAuthenticationError }> {
  // The JS wrapper authenticateAsync is always a function. On web the platform
  // module does not implement it, and calling the wrapper throws. Ask the
  // enrolled-level API, which web does implement, and skip the missing prompt.
  let level: LocalAuthentication.SecurityLevel;
  try {
    level = await LocalAuthentication.getEnrolledLevelAsync();
  } catch (error) {
    if (isUnavailable(error)) {
      return { ok: false, error: 'not_available' };
    }
    throw error;
  }
  if (level === LocalAuthentication.SecurityLevel.NONE) {
    return { ok: false, error: 'not_available' };
  }
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock MyTradez',
      cancelLabel: 'Cancel',
    });
    if (result.success) {
      return { ok: true };
    }
    return { ok: false, error: result.error };
  } catch (error) {
    if (isUnavailable(error)) {
      return { ok: false, error: 'not_available' };
    }
    throw error;
  }
}

function isUnavailable(error: unknown): boolean {
  return typeof error === 'object' && error != null && 'code' in error && error.code === 'ERR_UNAVAILABLE';
}
