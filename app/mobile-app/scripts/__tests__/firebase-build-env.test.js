const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const appConfig = require('../../app.config');
const { firebaseBuildEnv } = require('../lib/firebaseBuildEnv');

const fileFor = (packageName) =>
  JSON.stringify({
    project_info: { project_id: 'duncit-app' },
    client: [{ client_info: { android_client_info: { package_name: packageName } } }],
  });
const answering = (body) => jest.fn().mockResolvedValue({ json: async () => body });
const served = (file) =>
  answering({ data: { publicClientConfig: { firebase_google_services_json: file } } });

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'firebase-env-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const env = (over = {}) => ({
  EXPO_PUBLIC_API_URL: 'https://api.duncit.test//',
  RUNNER_TEMP: dir,
  ...over,
});

describe('firebaseBuildEnv', () => {
  it('writes the member app’s file outside the repo and names it for the build', async () => {
    const fetchImpl = served(fileFor('com.duncit.mobile'));
    const line = await firebaseBuildEnv({ env: env(), fetchImpl, log: jest.fn() });

    const path = join(dir, 'google-services.json');
    expect(line).toBe(`GOOGLE_SERVICES_JSON=${path}`);
    expect(readFileSync(path, 'utf8')).toBe(fileFor('com.duncit.mobile'));
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.duncit.test/graphql');
  });

  it('looks for the app being built, and falls back to the system temp folder', async () => {
    const line = await firebaseBuildEnv({
      env: env({ APP_IDENTIFIER: 'com.duncit.hoststudio', RUNNER_TEMP: '' }),
      fetchImpl: served(fileFor('com.duncit.hoststudio')),
      log: jest.fn(),
    });
    expect(line).toBe(`GOOGLE_SERVICES_JSON=${join(tmpdir(), 'google-services.json')}`);
  });

  it.each([
    ['a file without this app', served(fileFor('com.other.app'))],
    ['no saved file', served('')],
    ['a server that predates the field', answering({ errors: [{ message: 'no such field' }] })],
    ['an unreachable server', jest.fn().mockRejectedValue(new Error('ECONNREFUSED'))],
  ])('builds without push for %s', async (_name, fetchImpl) => {
    const log = jest.fn();
    await expect(firebaseBuildEnv({ env: env(), fetchImpl, log })).resolves.toBe('');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('building without push'));
  });

  it('asks nothing when the build names no server', async () => {
    const fetchImpl = jest.fn();
    await firebaseBuildEnv({ env: { RUNNER_TEMP: dir }, fetchImpl, log: jest.fn() });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('app.config.js', () => {
  const config = { name: 'Duncit', android: { package: 'com.duncit.mobile' } };
  afterEach(() => delete process.env.GOOGLE_SERVICES_JSON);

  it('leaves app.json as it is without a Firebase file', () => {
    expect(appConfig({ config })).toBe(config);
  });

  it('compiles in the fetched file', () => {
    process.env.GOOGLE_SERVICES_JSON = '/tmp/google-services.json';
    expect(appConfig({ config }).android).toEqual({
      package: 'com.duncit.mobile',
      googleServicesFile: '/tmp/google-services.json',
    });
  });
});
