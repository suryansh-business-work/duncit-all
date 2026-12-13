// eslint-disable-next-line @typescript-eslint/no-require-imports -- the CLI reads this CommonJS file as-is
const config = require('../react-native.config.js') as { dependencies: Record<string, unknown> };

describe('react-native.config', () => {
  it('keeps Truecaller out of both native builds, which have no setup for it', () => {
    // Exact match: Android and iOS unlinked, nothing else touched.
    expect(config.dependencies).toEqual({
      '@ajitpatel28/react-native-truecaller': { platforms: { android: null, ios: null } },
    });
  });
});
