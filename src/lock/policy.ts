import type { LocalAuthenticationError } from 'expo-local-authentication';
import type { AppStateStatus } from 'react-native';

export function appLockEnabled(value: string | null): boolean {
  return value === 'on';
}

export function journalLocked(args: { enabled: boolean; available: boolean; unlocked: boolean }): boolean {
  return args.enabled && args.available && !args.unlocked;
}

/** Face ID itself moves the app to inactive. Only a real background should lock again. */
export function shouldRelock(state: AppStateStatus): boolean {
  return state === 'background';
}

export function unlockMessage(error: LocalAuthenticationError): string {
  switch (error) {
    case 'user_cancel':
    case 'system_cancel':
    case 'app_cancel':
      return 'Unlock was canceled.';
    case 'lockout':
      return 'Too many attempts. Try again in a moment.';
    case 'not_enrolled':
    case 'not_available':
    case 'passcode_not_set':
      return 'This device has no screen lock set up.';
    case 'authentication_failed':
    case 'user_fallback':
    case 'timeout':
    case 'unable_to_process':
    case 'no_space':
    case 'unknown':
    case 'invalid_context':
      return 'The journal stays locked.';
    default: {
      const unexpected: never = error;
      return unexpected;
    }
  }
}
