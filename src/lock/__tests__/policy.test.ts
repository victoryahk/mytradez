import { appLockEnabled, journalLocked, shouldRelock, unlockMessage } from '../policy';

describe('app lock', () => {
  it('stays off unless the preference is exactly on', () => {
    expect(appLockEnabled(null)).toBe(false);
    expect(appLockEnabled('off')).toBe(false);
    expect(appLockEnabled('')).toBe(false);
    expect(appLockEnabled('on')).toBe(true);
  });

  it('covers the journal only when the lock is on, the device can ask, and it is not unlocked', () => {
    expect(journalLocked({ enabled: false, available: true, unlocked: false })).toBe(false);
    expect(journalLocked({ enabled: true, available: false, unlocked: false })).toBe(false);
    expect(journalLocked({ enabled: true, available: true, unlocked: true })).toBe(false);
    expect(journalLocked({ enabled: true, available: true, unlocked: false })).toBe(true);
  });

  it('locks again only when the app goes to the background', () => {
    expect(shouldRelock('background')).toBe(true);
    expect(shouldRelock('active')).toBe(false);
    expect(shouldRelock('inactive')).toBe(false);
    expect(shouldRelock('unknown')).toBe(false);
    expect(shouldRelock('extension')).toBe(false);
  });

  it('describes a canceled unlock without a raw error code', () => {
    expect(unlockMessage('user_cancel')).toBe('Unlock was canceled.');
    expect(unlockMessage('lockout')).toBe('Too many attempts. Try again in a moment.');
    expect(unlockMessage('authentication_failed')).toBe('The journal stays locked.');
    expect(unlockMessage('passcode_not_set')).toBe('This device has no screen lock set up.');
  });
});
