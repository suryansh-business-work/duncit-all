/**
 * Pure helpers behind scripts/bump-version.mjs: the semver step, the store
 * build number step, and the lockfile version rewrite. No file access here, so
 * every rule is tested in app-version.test.mjs.
 */

export const BUMP_KINDS = ['major', 'minor', 'patch'];

// Google Play refuses a versionCode above this.
export const MAX_VERSION_CODE = 2_100_000_000;

/** `1.4.9` + minor → `1.5.0`. Missing or non-numeric parts count as 0. */
export function bumpSemver(version, part) {
  if (!BUMP_KINDS.includes(part)) throw new Error(`'${part}' is not major/minor/patch`);
  const nums = String(version ?? '').split('.').map((n) => Number.parseInt(n, 10));
  const [major = 0, minor = 0, patch = 0] = nums.map((n) => (Number.isNaN(n) ? 0 : n));
  if (part === 'major') return `${major + 1}.0.0`;
  if (part === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * The store build number (Android versionCode = iOS buildNumber) moves +1 per
 * version. It never derives from a clock: Play flags a code that jumps far
 * past the last release.
 */
export function nextVersionCode(current) {
  const code = Number(current);
  if (!Number.isSafeInteger(code) || code < 1) throw new Error('expo.android.versionCode must be a positive integer');
  const next = code + 1;
  if (next > MAX_VERSION_CODE) throw new Error(`versionCode ${next} exceeds Google Play's ${MAX_VERSION_CODE} limit`);
  return next;
}

/**
 * Rewrites ONLY the root and packages[""] version of an npm v3 lockfile, so a
 * large (often CRLF) lockfile is not reformatted. `npm ci` refuses to install
 * when the lockfile's version disagrees with package.json.
 */
export function setLockfileVersion(lockText, name, version) {
  const escapedName = name.replaceAll(/[.*+?^${}()|[\]\\/]/g, String.raw`\$&`);
  let text = lockText;
  for (const indent of [2, 6]) {
    const re = new RegExp(String.raw`("name": "${escapedName}",\r?\n {${indent}}"version": ")[^"]+(")`);
    text = text.replace(re, `$1${version}$2`);
  }
  return text;
}
