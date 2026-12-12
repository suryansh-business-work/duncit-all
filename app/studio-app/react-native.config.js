/**
 * Venue Studio never links Truecaller's Android module.
 *
 * Its Android SDK ships Java 21 bytecode and needs the app compiled for it,
 * which only the member app's withTruecaller plugin sets up. This app has no
 * such plugin, so autolinking the module made every release build fail in
 * compileReleaseJavaWithJavac ("class file has wrong version 65.0, should be
 * 61.0"). Unlinked, the shared member-app screens find no native module and
 * show no Truecaller button (isTruecallerLinked), exactly as before.
 *
 * iOS is left as autolinking finds it: those builds already pass.
 */
module.exports = {
  dependencies: {
    '@ajitpatel28/react-native-truecaller': { platforms: { android: null } },
  },
};
