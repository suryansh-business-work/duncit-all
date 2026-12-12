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
 * 2. Duncit CRM app (app/crm-app) and the studio apps (app/studio-app: Venue
 *    Studio, Host Studio, Club Admin Studio, Brand Studio and Gig Jobs share it,
 *    on the version line Venue Studio started), each its own version line,
 *    moved by the same kind. Their store build numbers
 *    are NOT stamped here: their build workflows set them from the branch's
 *    commit count, which only ever grows. An app whose app.json is not
 *    committed yet is skipped.
 *
 * Called by the husky pre-commit hook (which asks major/minor/patch), and the
 * deploy workflow reads the member app's version into the DB on push.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
  if (!existsSync(lockPath)) return;
  writeFileSync(lockPath, setLockfileVersion(readFileSync(lockPath, 'utf8'), name, version));
}

/**
 * Whether git already tracks the file. An app still being written (its files
 * not committed yet) keeps the version its author gave it until its first
 * commit, and nobody else's commit picks its files up.
 */
function isTracked(path) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', path], { cwd: ROOT, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** One app with its own version line (app.json + package.json + lockfile). Skipped while its app.json is not committed. */
function bumpOwnLine(dir, label) {
  const jsonPath = at(`app/${dir}/app.json`);
  if (!existsSync(jsonPath) || !isTracked(jsonPath)) {
    console.log(`${label}: app/${dir}/app.json is not committed yet, its version is left as it is`);
    return;
  }
  const json = readJson(jsonPath);
  const current = json.expo?.version ?? '0.0.0';
  const next = bumpSemver(current, kind);
  json.expo.version = next;
  writeJson(jsonPath, json);
  const pkgPath = at(`app/${dir}/package.json`);
  if (existsSync(pkgPath)) writeVersion([pkgPath], at(`app/${dir}/package-lock.json`), next);
  console.log(`${label} version bumped (${kind}): ${current} -> ${next}`);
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

  // 2) Duncit CRM app and the studio apps (one version for all five).
  bumpOwnLine('crm-app', 'CRM');
  bumpOwnLine('studio-app', 'Studio apps');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
