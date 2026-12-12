/* eslint-env node */
const path = require('node:path');
const Module = require('node:module');

/**
 * Loads one of the member app's config plugins (app/mobile-app/plugins) instead
 * of copying it, so a fix there — the iOS scene life cycle, the NDK pin —
 * reaches Venue Studio too.
 *
 * Those files require `expo/config-plugins` by walking up from
 * app/mobile-app/, which finds nothing in CI, where only this app is
 * installed. NODE_PATH puts this app's node_modules on Node's global search
 * path first, so they resolve the very copy this app builds with.
 */
const OWN_MODULES = path.resolve(__dirname, '../node_modules');
const paths = (process.env.NODE_PATH ?? '').split(path.delimiter).filter(Boolean);
if (!paths.includes(OWN_MODULES)) {
  process.env.NODE_PATH = [OWN_MODULES, ...paths].join(path.delimiter);
  Module._initPaths();
}

module.exports = (name) => require(path.resolve(__dirname, '../../mobile-app/plugins', name));
