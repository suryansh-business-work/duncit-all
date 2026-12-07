// eslint-disable-next-line @typescript-eslint/no-require-imports -- the CLI reads this CommonJS file as-is
const config = require('../react-native.config.js') as {
  dependencies: Record<string, { platforms: Record<string, unknown> }>;
};

describe('react-native.config', () => {
  const truecaller = config.dependencies['@ajitpatel28/react-native-truecaller'];

  it('keeps Truecaller out of the Android build, which has no Java 21 setup for it', () => {
    expect(truecaller.platforms).toHaveProperty('android', null);
  });

  it('leaves iOS to autolinking and unlinks nothing else', () => {
    expect(truecaller.platforms).not.toHaveProperty('ios');
    expect(Object.keys(config.dependencies)).toEqual(['@ajitpatel28/react-native-truecaller']);
  });
});
