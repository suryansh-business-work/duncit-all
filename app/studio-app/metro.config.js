const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

/**
 * The studio apps are their own Expo project, but their screens ARE the member app's:
 * it imports them from ../mobile-app/src instead of copying them, so a fix in
 * the member app reaches both apps and the member app itself never changes.
 *
 * Three rules make that safe:
 *  - `@/…` is the member app's src (its own files import each other that way)
 *    and `@studio/…` is this app's src.
 *  - `@/generated/…` is THIS app's codegen output, which covers the member
 *    app's operations too (codegen.ts reads both trees).
 *  - Every bare import resolves from THIS app's node_modules only. A member
 *    file walking up to ../mobile-app/node_modules would load a second React.
 *    Files inside this app's node_modules still see their nested installs.
 */
const MEMBER_APP = path.resolve(__dirname, '../mobile-app');
const MEMBER_SRC = path.join(MEMBER_APP, 'src');
const OWN_SRC = path.resolve(__dirname, 'src');
const OWN_MODULES = path.resolve(__dirname, 'node_modules');

const config = getDefaultConfig(__dirname);

// The member app's src, its tamagui.config.ts and the assets its src requires
// (../../assets/…) — but none of its installs or build output.
config.watchFolders = [path.resolve(__dirname, '../../packages'), MEMBER_APP];
const escape = (dir) => dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const memberOutputs = [
  'node_modules',
  'android',
  'ios',
  'dist',
  'coverage',
  'coverage-measure',
  '.expo',
  'cypress-artifacts',
  '__tests__',
];
config.resolver.blockList = [
  ...[].concat(config.resolver.blockList ?? []),
  ...memberOutputs.map((dir) => new RegExp(`^${escape(path.join(MEMBER_APP, dir))}[\\\\/].*`)),
  new RegExp(`^${escape(path.join(MEMBER_SRC, 'generated'))}[\\\\/].*`),
];
config.resolver.nodeModulesPaths = [OWN_MODULES];
config.resolver.disableHierarchicalLookup = true;
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  'date-fns': path.join(OWN_MODULES, 'date-fns'),
  'date-fns-tz': path.join(OWN_MODULES, 'date-fns-tz'),
  '@duncit/forms': path.join(OWN_MODULES, '@duncit/forms'),
};

// The member app pins these to their CommonJS builds for Metro's ESM interop.
const cjsPins = {
  'graphql-request': 'graphql-request/build/cjs/index.js',
  'socket.io-client': 'socket.io-client/build/cjs/index.js',
  'engine.io-client': 'engine.io-client/build/cjs/index.js',
};

/** Member imports a studio app replaces, by the exact specifier member files use. */
const OVERRIDES = {
  '@/components/AppHeader': path.join(OWN_SRC, 'overrides/AppHeader.tsx'),
  // The member translator, with the sign-in screen's words in this app's own voice.
  '@/hooks/useTranslation': path.join(OWN_SRC, 'overrides/useTranslation.ts'),
  // The sign-in screens' background and the Getting started pictures: this app's own (Admin > Login Pages).
  '@/components/AuthBackground/useAuthHeroMedia': path.join(
    OWN_SRC,
    'overrides/useAuthHeroMedia.ts',
  ),
  '@/screens/IntroScreen/useIntroSlides': path.join(OWN_SRC, 'overrides/useIntroSlides.ts'),
  // The boot splash's art and mark: this app's own (Admin > Branding).
  '@/components/SplashOverlay/useSplashSource': path.join(OWN_SRC, 'overrides/useSplashSource.ts'),
  // Signing up reads as applying to this studio.
  '@/hooks/useSignupWords': path.join(OWN_SRC, 'overrides/useSignupWords.ts'),
  // Across the top of the sign-in screens: Venue Studio's "Use as a venue device".
  '@/components/AuthTopEntry': path.join(OWN_SRC, 'overrides/AuthTopEntry.tsx'),
  // The member client, plus a paired venue device's session on Venue Smart calls.
  '@/services/graphql.client': path.join(OWN_SRC, 'overrides/graphql.client.ts'),
  // The owner's venues, or a paired venue device's one venue.
  '@/hooks/useMyVenues': path.join(OWN_SRC, 'overrides/useMyVenues.ts'),
  // "Back to the counter" is Venue Studio's POS tab.
  '@/venueSmart/pos/useBackToPosHome': path.join(OWN_SRC, 'overrides/useBackToPosHome.ts'),
  // Venue Smart's camera set-up: this phone's ONVIF search and RTSP check (the camera runtime).
  '@/venueSmart/cameras/useLanCameraDiscovery': path.join(
    OWN_SRC,
    'venueSmart/runtime/lan/useLanCameraDiscovery.ts',
  ),
  // A network camera's sign-in: typed in Add a camera, kept in this phone's secure store.
  '@/venueSmart/cameras/cameraSignIn': path.join(OWN_SRC, 'overrides/cameraSignIn.tsx'),
  // Watching a camera live: over the venue's own Wi-Fi first, then through Duncit.
  '@/venueSmart/live/liveConnection': path.join(OWN_SRC, 'overrides/liveConnection.ts'),
  // Under "This phone" in Add a camera: "Use this phone as the camera", not "Get Venue Studio".
  '@/venueSmart/cameras/ThisPhoneCameraEntry': path.join(
    OWN_SRC,
    'overrides/ThisPhoneCameraEntry.tsx',
  ),
};

/**
 * Framework-free shared code compiled from source, without installing its
 * package: @duncit/venue-food is an MUI package, but its ./pos money math and
 * @duncit/venue-vision import nothing, so Venue Smart reads them directly.
 */
const PACKAGES = path.resolve(__dirname, '../../packages');
const SHARED_SOURCES = {
  '@duncit/venue-food/pos': path.join(PACKAGES, 'venue-food/src/pos/index.ts'),
  '@duncit/venue-vision': path.join(PACKAGES, 'venue-vision/src/index.ts'),
};

/** Where an aliased specifier points, or null for an ordinary import. */
function aliasTarget(moduleName) {
  if (SHARED_SOURCES[moduleName]) return SHARED_SOURCES[moduleName];
  // Member modules a studio app answers with its own (see src/overrides).
  if (OVERRIDES[moduleName]) return OVERRIDES[moduleName];
  if (moduleName.startsWith('@/generated/')) return path.join(OWN_SRC, moduleName.slice(2));
  if (moduleName.startsWith('@/')) return path.join(MEMBER_SRC, moduleName.slice(2));
  if (moduleName.startsWith('@studio/')) return path.join(OWN_SRC, moduleName.slice(8));
  return null;
}

// Venue Smart's on-device person detector ships as a bundled .tflite asset (src/venueSmart/runtime/model).
config.resolver.assetExts = [...config.resolver.assetExts, 'tflite'];

const baseResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = baseResolveRequest ?? context.resolveRequest;
  if (cjsPins[moduleName]) {
    return { type: 'sourceFile', filePath: path.join(OWN_MODULES, cjsPins[moduleName]) };
  }
  const target = aliasTarget(moduleName);
  // A package installed here may keep its own copy of a dependency in a nested
  // node_modules (npm does that on a version clash), so imports made from inside
  // this app's node_modules walk up as Node would; they still end at OWN_MODULES.
  const fromOwnModules = context.originModulePath.startsWith(OWN_MODULES + path.sep);
  const lookup = fromOwnModules ? { ...context, disableHierarchicalLookup: false } : context;
  return resolve(lookup, target ?? moduleName, platform);
};

module.exports = config;
