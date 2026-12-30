/**
 * Search against a real OpenSearch node and a replica-set MongoDB, neither of
 * which the other suites start. Needs OPENSEARCH_TEST_URL (infra/opensearch/README.md).
 * @type {import('jest').Config}
 */
const { projects } = require('./jest.config');

const { setupFilesAfterEnv, globalSetup, globalTeardown, ...base } = projects[1];

module.exports = {
  ...base,
  displayName: 'opensearch',
  testMatch: ['<rootDir>/src/services/search/__tests__/cluster-tests/**/*.test.ts'],
};
