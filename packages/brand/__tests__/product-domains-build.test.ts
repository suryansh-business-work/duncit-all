import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildEnv, PRODUCT_DOMAINS_DEFINE, productDomainsPlugin } from '../src/product-domains-build';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'product-domains-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

const write = (file: string, body: string) => writeFileSync(join(dir, file), body);
const built = (result: { define: Record<string, string> }) => JSON.parse(result.define[PRODUCT_DOMAINS_DEFINE]);

describe('buildEnv', () => {
  it('layers the .env files in Vite order, with the process environment on top', () => {
    write('.env', 'A=base\nB=base\nC=base\nD=base\nE=base\n');
    write('.env.local', 'B=local\n');
    write('.env.staging', 'C=mode\n');
    write('.env.staging.local', 'D=mode-local\n');

    expect(buildEnv(dir, 'staging', { E: 'process' })).toEqual({ A: 'base', B: 'local', C: 'mode', D: 'mode-local', E: 'process' });
  });

  it('is just the process environment when there are no .env files', () => {
    expect(buildEnv(dir, 'production', { PUBLIC_GRAPHQL_URL: 'https://x.test/graphql' })).toEqual({
      PUBLIC_GRAPHQL_URL: 'https://x.test/graphql',
    });
  });

  it('reads the real process environment by default', () => {
    expect(buildEnv(dir, 'production')).toEqual(expect.objectContaining({ PATH: process.env.PATH }));
  });
});

describe('productDomainsPlugin', () => {
  it('asks the endpoint from the mode\'s .env file and defines the answer', async () => {
    write('.env.staging', 'PUBLIC_GRAPHQL_URL=https://staging.server.duncit.com/graphql\n');
    const fetchDomains = vi.fn().mockResolvedValue({ main_site_url: 'https://staging.duncit.com' });
    const plugin = productDomainsPlugin({ fetchDomains, processEnv: {} });

    const result = await plugin.config({ root: dir }, { mode: 'staging', command: 'build' });

    expect(plugin.name).toBe('duncit-product-domains');
    expect(fetchDomains).toHaveBeenCalledWith('https://staging.server.duncit.com/graphql');
    expect(built(result)).toEqual({ main_site_url: 'https://staging.duncit.com' });
  });

  it('defines an empty object when the server did not answer, so the build still succeeds', async () => {
    const fetchDomains = vi.fn().mockResolvedValue(null);
    const plugin = productDomainsPlugin({ fetchDomains, processEnv: {} });

    const result = await plugin.config({ root: dir }, { mode: 'production', command: 'build' });

    expect(fetchDomains).toHaveBeenCalledWith('https://server.duncit.com/graphql');
    expect(built(result)).toEqual({});
  });

  it('asks the local API on a dev server, and reads envDir over root', async () => {
    const fetchDomains = vi.fn().mockResolvedValue({});
    const plugin = productDomainsPlugin({ fetchDomains, processEnv: {} });

    await plugin.config({ root: '/nowhere', envDir: dir }, { mode: 'development', command: 'serve' });

    expect(fetchDomains).toHaveBeenCalledWith('http://localhost:2001/graphql');
  });

  it('reads the working directory when Vite names neither', async () => {
    write('.env.production', 'PUBLIC_GRAPHQL_URL=https://cwd.test/graphql\n');
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    const fetchDomains = vi.fn().mockResolvedValue({});
    const plugin = productDomainsPlugin({ fetchDomains, processEnv: {} });

    await plugin.config({ envDir: false }, { mode: 'production', command: 'build' });

    expect(fetchDomains).toHaveBeenCalledWith('https://cwd.test/graphql');
  });

  it('asks each endpoint once across the Vite instances of one build', async () => {
    const fetchDomains = vi.fn().mockResolvedValue({ mweb_url: 'https://mweb.duncit.com' });
    const plugin = productDomainsPlugin({ fetchDomains, processEnv: { PUBLIC_GRAPHQL_URL: 'https://server.duncit.com/graphql' } });

    const first = await plugin.config({ root: dir }, { mode: 'production', command: 'build' });
    const second = await plugin.config({ root: dir }, { mode: 'production', command: 'build' });

    expect(fetchDomains).toHaveBeenCalledTimes(1);
    expect(built(second)).toEqual(built(first));
  });

  it('uses the shared fetch by default, which warns and falls back when the server is unreachable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED')));
    const plugin = productDomainsPlugin({ processEnv: { PUBLIC_GRAPHQL_URL: 'http://127.0.0.1:9/graphql' } });

    const result = await plugin.config({ root: dir }, { mode: 'production', command: 'build' });

    expect(built(result)).toEqual({});
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('[product-domains]'),
      expect.objectContaining({ graphqlUrl: 'http://127.0.0.1:9/graphql', error: expect.stringContaining('ECONNREFUSED') }),
    );
    vi.unstubAllGlobals();
  });
});
