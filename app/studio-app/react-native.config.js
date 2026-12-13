/**
 * The studio apps never link Truecaller's native module, on either platform.
 * The member app's withTruecaller plugin does the setup it needs, and this app
 * has no such plugin:
 *
 * - Android: its SDK ships Java 21 bytecode, and compileReleaseJavaWithJavac
 *   failed ("class file has wrong version 65.0, should be 61.0").
 * - iOS: TrueSDK's asset catalog collides with the app's own, and the archive
 *   failed ("Multiple commands produce ... Assets.car").
 *
 * Unlinked, the shared member-app screens find no native module and show no
 * Truecaller button (isTruecallerLinked).
 */
module.exports = {
  dependencies: {
    '@ajitpatel28/react-native-truecaller': { platforms: { android: null, ios: null } },
  },
};
