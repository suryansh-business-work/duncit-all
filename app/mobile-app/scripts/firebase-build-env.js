#!/usr/bin/env node
/**
 * Fetches the `google-services.json` this Android build compiles in, writes it
 * outside the repo and prints `GOOGLE_SERVICES_JSON=<path>` for $GITHUB_ENV,
 * which app.config.js hands to `expo prebuild`.
 *
 * It lives in Tech → Environment → Mobile push and reaches the build through
 * the server's public client config, like the Truecaller identifiers. Never
 * fails the build: with no file (or one that does not list this app, which
 * Gradle would refuse) the app is built as before and registers no push token.
 *
 * Usage: node scripts/firebase-build-env.js >> "$GITHUB_ENV"
 * Reads EXPO_PUBLIC_API_URL and APP_IDENTIFIER (default: the member app's).
 */
const { firebaseBuildEnv } = require('./lib/firebaseBuildEnv');

firebaseBuildEnv({ env: process.env, fetchImpl: fetch, log: console.error })
  .then((line) => {
    if (line) console.log(line);
  })
  .catch((error) => {
    console.error('firebase-build-env: failed —', String(error));
    process.exitCode = 1;
  });
