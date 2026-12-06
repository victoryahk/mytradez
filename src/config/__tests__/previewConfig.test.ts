declare function require(id: string): unknown;

type ExpoConfig = {
  expo: {
    owner?: string;
    runtimeVersion?: { policy?: string };
    updates?: { url?: string };
    extra?: { eas?: { projectId?: string } };
    plugins?: (string | [string, Record<string, unknown>])[];
    android?: { permissions?: string[]; blockedPermissions?: string[] };
  };
};

type PackageJson = {
  dependencies?: Record<string, string>;
};

const app = require('../../../app.json') as ExpoConfig;
const pkg = require('../../../package.json') as PackageJson;

describe('Expo preview config', () => {
  it('points preview updates at the fluiddesigns project', () => {
    expect(app.expo.owner).toBe('fluiddesigns');
    expect(app.expo.extra?.eas?.projectId).toBe('04dfefd0-6b90-4c49-9af9-8443e2066c75');
    expect(app.expo.runtimeVersion).toEqual({ policy: 'appVersion' });
    expect(app.expo.updates?.url).toBe('https://u.expo.dev/04dfefd0-6b90-4c49-9af9-8443e2066c75');
    expect(pkg.dependencies?.['expo-updates']).toBe('~58.0.22');
  });

  it('does not declare RECORD_AUDIO, including twice', () => {
    const permissions = [
      ...(app.expo.android?.permissions ?? []),
      ...(app.expo.android?.blockedPermissions ?? []),
    ];
    expect(permissions.filter((permission) => permission.includes('RECORD_AUDIO'))).toEqual([]);

    const imagePicker = app.expo.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
    );
    expect(Array.isArray(imagePicker) ? imagePicker[1] : null).toMatchObject({
      cameraPermission: false,
      microphonePermission: false,
    });
  });
});
