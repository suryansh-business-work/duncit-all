import { getRuntimeEnvValue } from '../../runtimeEnv';
import { getUrlConfigs, isTestServer, stagingTwin, stagingUrls } from '../../url-configs';

jest.mock('../../runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

const env = getRuntimeEnvValue as jest.Mock;
const withEnv = (values: Record<string, string>) => env.mockImplementation(async (key: string) => values[key] ?? '');

beforeEach(() => jest.clearAllMocks());

describe('isTestServer', () => {
  it.each([
    [{ IS_DEVELOPMENT: 'true' }, true],
    [{ SERVER_URL: 'https://staging.server.duncit.com' }, true],
    [{ SERVER_URL: 'https://server.duncit.com' }, false],
    // Nothing known counts as production, so sample data never leaks there.
    [{}, false],
  ])('%j → %s', async (values, wanted) => {
    withEnv(values);
    expect(await isTestServer()).toBe(wanted);
  });
});

describe('defaults per environment', () => {
  it('development: every console on localhost', async () => {
    withEnv({ IS_DEVELOPMENT: 'true' });
    const urls = await getUrlConfigs();
    expect(urls.isDevelopment).toBe(true);
    expect(urls).toMatchObject({ financeUrl: 'http://localhost:2008', loyaltyUrl: 'http://localhost:2047', supportUrl: 'http://localhost:2010' });
  });

  it('production: the duncit.com hosts, the ads console on ads-portal', async () => {
    withEnv({ SERVER_URL: 'https://server.duncit.com' });
    const urls = await getUrlConfigs();
    expect(urls).toMatchObject({
      adsUrl: 'https://ads-portal.duncit.com',
      adsSiteUrl: 'https://ads.duncit.com',
      financeUrl: 'https://finance.duncit.com',
      loyaltyUrl: 'https://loyalty.duncit.com',
      supportUrl: 'https://support.duncit.com',
      earnwithUrl: 'https://earnwith.duncit.com',
    });
  });

  it('staging: every product domain is its staging twin, the server, MCP and Lite addresses are not', async () => {
    withEnv({ SERVER_URL: 'https://staging.server.duncit.com' });
    const urls = await getUrlConfigs();
    expect(urls).toMatchObject({
      serverUrl: 'https://staging.server.duncit.com',
      adminUrl: 'https://staging.admin.duncit.com',
      websiteUrl: 'https://staging.duncit.com',
      mwebUrl: 'https://staging.mweb.duncit.com',
      financeUrl: 'https://staging.finance.duncit.com',
      podsUrl: 'https://staging.pods.duncit.com',
      mcpUrl: 'https://mcp.duncit.com',
      liteUrl: 'https://lite.duncit.com',
    });
  });
});

it('a value set in the Tech portal or the server env wins over the default', async () => {
  withEnv({ SERVER_URL: 'https://staging.server.duncit.com', FINANCE_URL: 'https://money.example', SUPPORT_URL: 'https://help.example' });
  const urls = await getUrlConfigs();
  expect(urls.financeUrl).toBe('https://money.example');
  expect(urls.supportUrl).toBe('https://help.example');
});

it('stagingTwin and stagingUrls build the staging hosts', () => {
  expect(stagingTwin('https://admin.duncit.com')).toBe('https://staging.admin.duncit.com');
  expect(stagingUrls()).toMatchObject({ ecommUrl: 'https://staging.ecomm.duncit.com', graphqlUrl: 'https://server.duncit.com/graphql' });
});
