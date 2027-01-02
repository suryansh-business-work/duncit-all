/**
 * The work behind scripts/firebase-build-env.js: asks the server for the saved
 * `google-services.json` and writes it for the app being built.
 */
const { writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const appJson = require('../../app.json');

const QUERY = '{ publicClientConfig { firebase_google_services_json } }';

/** The URL without trailing slashes — a loop, not a backtracking regex. */
const withoutTrailingSlashes = (value) => {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end -= 1;
  return value.slice(0, end);
};

/** Whether the file has a client for this package: Gradle fails the build otherwise. */
const listsPackage = (json, packageName) => {
  try {
    return JSON.parse(json).client.some(
      (client) => client?.client_info?.android_client_info?.package_name === packageName,
    );
  } catch {
    return false;
  }
};

/** The saved file's text, or '' when the server has none or cannot be asked. */
async function readFile(base, fetchImpl, log) {
  if (!base) return '';
  try {
    const res = await fetchImpl(`${base}/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: QUERY }),
      signal: AbortSignal.timeout(30_000),
    });
    const json = await res.json();
    if (json?.errors)
      log(`firebase-build-env: server answered ${JSON.stringify(json.errors).slice(0, 300)}`);
    return json?.data?.publicClientConfig?.firebase_google_services_json ?? '';
  } catch (error) {
    log(`firebase-build-env: could not read the public client config — ${String(error)}`);
    return '';
  }
}

/** Writes the file for this app and returns the $GITHUB_ENV line, or '' when there is none to use. */
async function firebaseBuildEnv({ env, fetchImpl, log }) {
  const packageName = env.APP_IDENTIFIER || appJson.expo.android.package;
  const base = withoutTrailingSlashes(String(env.EXPO_PUBLIC_API_URL || ''));
  const file = await readFile(base, fetchImpl, log);
  if (!listsPackage(file, packageName)) {
    log(`firebase-build-env: no google-services.json for ${packageName}; building without push`);
    return '';
  }
  const path = join(env.RUNNER_TEMP || tmpdir(), 'google-services.json');
  writeFileSync(path, file);
  log(`firebase-build-env: google-services.json for ${packageName} is in place`);
  return `GOOGLE_SERVICES_JSON=${path}`;
}

module.exports = { firebaseBuildEnv };
