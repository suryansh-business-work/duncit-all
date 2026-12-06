#!/usr/bin/env node
/**
 * Bumps the app versions on every commit.
 *
 *   node scripts/bump-version.mjs <major|minor|patch>
 *
 * 1. Member app + mWeb (one unified version). Source of truth =
 *    app/mobile-app/app.json (expo.version); the same version is written to
 *    app/mobile-app/package.json and app/mweb/package.json so every surface
 *    (login screens, sidebars) and the deploy's DB sync agree. The store build
 *    number (expo.android.versionCode = expo.ios.buildNumber) goes up by 1.
 * 2. Duncit CRM app (app/crm-app), its own version line, moved by the same
 *    kind. Its store build number is NOT stamped here: the CRM build workflows
 *    set it from the branch's commit count, which only ever grows.
 *
 * Called by the husky pre-commit hook (which asks major/minor/patch), and the
 * deploy workflow reads the member app's version into the DB on push.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { BUMP_KINDS, bumpSemver, nextVersionCode, setLockfileVersion } from './lib/app-version.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const at = (path) => join(ROOT, path);

const kind = (process.argv[2] ?? '').toLowerCase();
if (!BUMP_KINDS.includes(kind)) {
  console.error('Usage: node scripts/bump-version.mjs <major|minor|patch>');
  process.exit(1);
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, obj) => writeFileSync(path, `${JSON.stringify(obj, null, 2)}\n`, 'utf8');

function writeVersion(pkgPaths, lockPath, version) {
  for (const pkgPath of pkgPaths) {
    const pkg = readJson(pkgPath);
    pkg.version = version;
    writeJson(pkgPath, pkg);
  }
  const name = readJson(pkgPaths[0]).name;
  writeFileSync(lockPath, setLockfileVersion(readFileSync(lockPath, 'utf8'), name, version));
}

try {
  // 1) Member app + mWeb.
  const appJsonPath = at('app/mobile-app/app.json');
  const appJson = readJson(appJsonPath);
  const current = appJson.expo?.version ?? '0.0.0';
  const next = bumpSemver(current, kind);
  const versionCode = appJson.expo.android?.versionCode;
  const nextCode = nextVersionCode(versionCode);
  appJson.expo.version = next;
  appJson.expo.android.versionCode = nextCode;
  appJson.expo.ios.buildNumber = String(nextCode);
  writeJson(appJsonPath, appJson);
  writeVersion([at('app/mobile-app/package.json'), at('app/mweb/package.json')], at('app/mobile-app/package-lock.json'), next);
  console.log(`Version bumped (${kind}): ${current} -> ${next}, build ${versionCode} -> ${nextCode}`);

  // 2) Duncit CRM app.
  const crmJsonPath = at('app/crm-app/app.json');
  const crmJson = readJson(crmJsonPath);
  const crmCurrent = crmJson.expo?.version ?? '0.0.0';
  const crmNext = bumpSemver(crmCurrent, kind);
  crmJson.expo.version = crmNext;
  writeJson(crmJsonPath, crmJson);
  writeVersion([at('app/crm-app/package.json')], at('app/crm-app/package-lock.json'), crmNext);
  console.log(`CRM version bumped (${kind}): ${crmCurrent} -> ${crmNext}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
