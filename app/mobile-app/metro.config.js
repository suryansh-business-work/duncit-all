const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The mobile app is a standalone npm project, not a pnpm workspace member, so we
// only widen Metro's watch scope to the shared design-token package (linked via
// the `@duncit/auth-tokens` file: dependency). We deliberately do NOT add the
// monorepo root node_modules to resolution — that would mix pnpm's React copy
// with the app's and break the bundle.
config.watchFolders = [path.resolve(__dirname, '../../packages')];

// Linked workspace packages (@duncit/datetime) are bundled from their own
// SOURCE, so their peer imports resolve by walking up from packages/<name>/ —
// which finds nothing in Docker/CI, where only app/mobile-app is installed.
// extraNodeModules points those names at this app's copy while still letting
// Metro resolve the package normally (package.json exports honoured); pinning a
// file instead would bypass exports and load the unusable ESM build.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  'date-fns': path.resolve(__dirname, 'node_modules/date-fns'),
  'date-fns-tz': path.resolve(__dirname, 'node_modules/date-fns-tz'),
  // @duncit/verification imports @duncit/forms/schemas from packages/verification/ (empty in CI).
  '@duncit/forms': path.resolve(__dirname, 'node_modules/@duncit/forms'),
};

// Expo SDK 54 enables package exports, so Metro prefers each package's ESM
// `import` condition. For a few deps that ESM build is unusable under Metro, so
// we pin them to their CommonJS build:
//   - graphql-request@6: its top-level `import crossFetch, * as CrossFetch from
//     'cross-fetch'` trips Metro's ESM↔CJS interop (cross-fetch is CJS, so
//     `_interopNamespace` throws "Cannot set property default … only a getter").
//   - socket.io-client / engine.io-client: their ESM builds use extensionless
//     relative imports Metro can't resolve, so Metro fails on `build/esm/index.js`.
//     (socket.io-parser / engine.io-parser / component-emitter have no `import`
//     export condition, so they already resolve to CJS via `main`.)
const cjsPins = {
  'graphql-request': 'node_modules/graphql-request/build/cjs/index.js',
  'socket.io-client': 'node_modules/socket.io-client/build/cjs/index.js',
  'engine.io-client': 'node_modules/engine.io-client/build/cjs/index.js',
};
const resolvedCjsPins = Object.fromEntries(
  Object.entries(cjsPins).map(([name, rel]) => [name, path.resolve(__dirname, rel)]),
);
// Framework-free shared code compiled from source without installing its package:
// @duncit/venue-food is an MUI package, but its ./pos money math imports nothing,
// so Venue Smart's POS reads it directly (jest and tsconfig agree).
const sharedSources = {
  '@duncit/venue-food/pos': path.resolve(__dirname, '../../packages/venue-food/src/pos/index.ts'),
};
const baseResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const pinned = resolvedCjsPins[moduleName] ?? sharedSources[moduleName];
  if (pinned) {
    return { type: 'sourceFile', filePath: pinned };
  }
  return (baseResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
