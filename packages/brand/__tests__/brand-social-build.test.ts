import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { brandSocialLinksPlugin } from '../src/brand-social-build';
import { BRAND_SOCIAL_LINKS_DEFINE } from '../src/social-accounts';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'brand-social-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const baked = (result: { define: Record<string, string> }) => JSON.parse(result.define[BRAND_SOCIAL_LINKS_DEFINE]);
const instagram = { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit_app/', tooltip: '' };

describe('brandSocialLinksPlugin', () => {
  it("bakes the server's switched-on profiles into the build", async () => {
    const fetchLinks = vi.fn().mockResolvedValue([instagram]);
    const plugin = brandSocialLinksPlugin({ fetchLinks, processEnv: { PUBLIC_GRAPHQL_URL: 'https://staging.server.duncit.com/graphql' } });

    const result = await plugin.config({ root: dir }, { mode: 'staging', command: 'build' });

    expect(plugin.name).toBe('duncit-brand-social-links');
    expect(fetchLinks).toHaveBeenCalledWith('https://staging.server.duncit.com/graphql');
    expect(baked(result)).toEqual([instagram]);
  });

  it('bakes an empty list as empty, so a site shows no row', async () => {
    const plugin = brandSocialLinksPlugin({ fetchLinks: vi.fn().mockResolvedValue([]), processEnv: {} });

    expect(baked(await plugin.config({ root: dir }, { mode: 'production', command: 'build' }))).toEqual([]);
  });

  it('bakes null when the server is unreachable, and the build still succeeds', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED')));
    const plugin = brandSocialLinksPlugin({ processEnv: { PUBLIC_GRAPHQL_URL: 'http://127.0.0.1:9/graphql' } });

    const result = await plugin.config({ root: dir }, { mode: 'production', command: 'build' });

    expect(baked(result)).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('[brand-social-links]'),
      expect.objectContaining({ graphqlUrl: 'http://127.0.0.1:9/graphql', error: expect.stringContaining('ECONNREFUSED') }),
    );
  });

  it('asks once across the Vite instances of one build', async () => {
    const fetchLinks = vi.fn().mockResolvedValue([instagram]);
    const plugin = brandSocialLinksPlugin({ fetchLinks, processEnv: {} });

    await plugin.config({ root: dir }, { mode: 'production', command: 'build' });
    await plugin.config({ root: dir }, { mode: 'production', command: 'build' });

    expect(fetchLinks).toHaveBeenCalledTimes(1);
  });
});
