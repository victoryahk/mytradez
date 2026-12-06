import { confirmDeviceOwner } from '../deviceLock';
import { getEnrolledLevelAsync, authenticateAsync } from 'expo-local-authentication';

jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(),
  authenticateAsync: jest.fn(),
}));

const mockGetEnrolledLevelAsync = jest.mocked(getEnrolledLevelAsync);
const mockAuthenticateAsync = jest.mocked(authenticateAsync);

describe('confirmDeviceOwner', () => {
  beforeEach(() => {
    mockGetEnrolledLevelAsync.mockReset();
    mockAuthenticateAsync.mockReset();
  });

  it('retries a web unlock in place when the platform has no prompt', async () => {
    mockGetEnrolledLevelAsync.mockResolvedValue(0);
    mockAuthenticateAsync.mockRejectedValue(
      Object.assign(new Error('authenticateAsync is not available on web'), { code: 'ERR_UNAVAILABLE' }),
    );

    await expect(confirmDeviceOwner()).resolves.toEqual({ ok: false, error: 'not_available' });
    await expect(confirmDeviceOwner()).resolves.toEqual({ ok: false, error: 'not_available' });
    expect(mockAuthenticateAsync).not.toHaveBeenCalled();
  });

  it('turns a missing prompt into a failed attempt instead of throwing', async () => {
    mockGetEnrolledLevelAsync.mockResolvedValue(3);
    mockAuthenticateAsync.mockRejectedValue(
      Object.assign(new Error('authenticateAsync is not available on web'), { code: 'ERR_UNAVAILABLE' }),
    );

    await expect(confirmDeviceOwner()).resolves.toEqual({ ok: false, error: 'not_available' });
    await expect(confirmDeviceOwner()).resolves.toEqual({ ok: false, error: 'not_available' });
    expect(mockAuthenticateAsync).toHaveBeenCalledTimes(2);
  });

  it('returns a canceled prompt so the screen can ask again', async () => {
    mockGetEnrolledLevelAsync.mockResolvedValue(3);
    mockAuthenticateAsync.mockResolvedValue({ success: false, error: 'user_cancel' });

    await expect(confirmDeviceOwner()).resolves.toEqual({ ok: false, error: 'user_cancel' });
    mockAuthenticateAsync.mockResolvedValue({ success: true });
    await expect(confirmDeviceOwner()).resolves.toEqual({ ok: true });
  });
});
