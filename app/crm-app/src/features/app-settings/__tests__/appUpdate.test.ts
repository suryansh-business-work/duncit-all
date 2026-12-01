import {
  compareVersions,
  installUrl,
  latestBuildHere,
  updateState,
  type LatestBuild,
} from '../appUpdate';

/** Settings › App version: the newest build for this phone, and whether it is newer than the app. */

const build = (over: Partial<LatestBuild> = {}): LatestBuild => ({
  version: '1.0.0',
  build_number: '5120',
  created_at: null,
  artifacts: [
    { kind: 'AAB', url: 'https://builds.duncit.com/app.aab', size_mb: 60 },
    { kind: 'APK', url: 'https://builds.duncit.com/app.apk', size_mb: 48.2 },
  ],
  ...over,
});
const installed = (version: string, buildNumber: string | null = null) => ({
  version,
  buildNumber,
});

describe('compareVersions', () => {
  it('compares part by part, a missing part being zero', () => {
    expect(compareVersions('1.2.0', '1.1.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '1.0.1')).toBeLessThan(0);
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0')).toBe(0);
    expect(compareVersions('beta', '')).toBe(0);
  });
});

describe('updateState', () => {
  it('goes by the version first', () => {
    expect(updateState(installed('1.0.0', '9999'), build({ version: '1.1.0' }))).toBe('newer');
    expect(updateState(installed('2.0.0', '1'), build({ version: '1.1.0' }))).toBe('current');
  });

  it('then by the build number, when both are known', () => {
    expect(updateState(installed('1.0.0', '5000'), build())).toBe('newer');
    expect(updateState(installed('1.0.0', '5120'), build())).toBe('current');
    expect(updateState(installed('1.0.0', '6000'), build())).toBe('current');
  });

  it('claims nothing when the builds cannot be told apart', () => {
    expect(updateState(installed('1.0.0'), build())).toBe('unknown');
    expect(updateState(installed(''), build())).toBe('unknown');
    expect(updateState(installed('1.0.0', '5000'), build({ build_number: null }))).toBe('unknown');
  });
});

describe('latestBuildHere', () => {
  const downloads = {
    production: build({ version: 'android' }),
    staging: build({ version: 'android-staging' }),
    ios_production: build({ version: 'ios' }),
    ios_staging: null,
  };

  it('is this platform’s build of the environment the app talks to', () => {
    const production = 'https://server.duncit.com';
    const staging = 'https://staging.server.duncit.com';
    expect(latestBuildHere(downloads, 'android', production)?.version).toBe('android');
    expect(latestBuildHere(downloads, 'android', staging)?.version).toBe('android-staging');
    expect(latestBuildHere(downloads, 'ios', production)?.version).toBe('ios');
    expect(latestBuildHere(downloads, 'ios', staging)).toBeNull();
    expect(latestBuildHere({ ...downloads, production: null }, 'android', production)).toBeNull();
  });
});

describe('installUrl', () => {
  it('is the APK, never the AAB; an iPhone’s file cannot be installed', () => {
    expect(installUrl(build())).toBe('https://builds.duncit.com/app.apk');
    expect(
      installUrl(
        build({
          artifacts: [{ kind: 'IPA', url: 'https://builds.duncit.com/a.ipa', size_mb: 70 }],
        }),
      ),
    ).toBeNull();
    expect(installUrl(build({ artifacts: [{ kind: 'APK', url: '', size_mb: null }] }))).toBeNull();
  });
});
