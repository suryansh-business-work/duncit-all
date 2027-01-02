/* eslint-env node */

/**
 * app.json stays the configuration; this only adds the Firebase file a CI
 * Android build fetched (scripts/firebase-build-env.js), which is never in the repo.
 */
module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  if (!googleServicesFile) return config;
  return { ...config, android: { ...config.android, googleServicesFile } };
};
