import { Client } from '@opensearch-project/opensearch';
import { closeSearchClient, indexPrefix, searchClient, searchConfigured } from '../../search.config';

const close = jest.fn();
jest.mock('@opensearch-project/opensearch', () => ({ Client: jest.fn(() => ({ close })) }));

const saved = { ...process.env };
afterEach(async () => {
  await closeSearchClient();
  process.env = { ...saved };
});

describe('search configuration', () => {
  it('is off, with a local prefix, until the host gives an address', () => {
    delete process.env.OPENSEARCH_URL;
    delete process.env.OPENSEARCH_INDEX_PREFIX;
    expect(searchConfigured()).toBe(false);
    expect(indexPrefix()).toBe('duncit-local');
    process.env.OPENSEARCH_URL = 'https://search:9200';
    process.env.OPENSEARCH_INDEX_PREFIX = 'duncit-staging';
    expect(searchConfigured()).toBe(true);
    expect(indexPrefix()).toBe('duncit-staging');
  });

  it('opens one client with the credentials and the private CA, and a new one after closing', async () => {
    Object.assign(process.env, { OPENSEARCH_URL: 'https://search:9200', OPENSEARCH_USERNAME: 'app', OPENSEARCH_PASSWORD: 'pw', OPENSEARCH_CA_BASE64: Buffer.from('CERT').toString('base64') });
    expect(searchClient()).toBe(searchClient());
    expect(Client).toHaveBeenCalledTimes(1);
    expect(Client).toHaveBeenCalledWith(expect.objectContaining({ node: 'https://search:9200', auth: { username: 'app', password: 'pw' }, ssl: { ca: 'CERT' } }));
    await closeSearchClient();
    expect(close).toHaveBeenCalledTimes(1);
    searchClient();
    expect(Client).toHaveBeenCalledTimes(2);
  });

  it('sends no empty credentials to a node without security', () => {
    delete process.env.OPENSEARCH_USERNAME;
    delete process.env.OPENSEARCH_CA_BASE64;
    searchClient();
    expect(jest.mocked(Client).mock.calls[0][0]).not.toHaveProperty('auth');
    expect(jest.mocked(Client).mock.calls[0][0]).not.toHaveProperty('ssl');
  });
});
