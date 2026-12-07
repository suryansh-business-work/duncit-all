import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

const render = vi.fn();

vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  existsSync: () => true,
}));

/** Where server/ssr.ts looks for the render bundle, with forward slashes. */
const SSR_ENTRY = fileURLToPath(new URL('../ssr/entry-server.mjs', import.meta.url)).replaceAll(String.fromCodePoint(92), '/');

// The bundle is loaded by file URL; hand the loader the plain path so the mock below answers it.
vi.mock('node:url', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:url')>();
  return { ...actual, pathToFileURL: (path: string) => ({ href: path.replaceAll(String.fromCodePoint(92), '/') }) };
});

describe('renderStorePage', () => {
  it('hands the render bundle the product domains the page is written with', async () => {
    vi.doMock(SSR_ENTRY, () => ({ render: (...args: unknown[]) => render(...args) }));
    const output = { html: '<main></main>', state: { apollo: {} }, status: 200 };
    render.mockResolvedValue(output);
    const { renderStorePage } = await import('../ssr');
    const { GRAPHQL_URL } = await import('../config');
    const domains = { mweb_url: 'https://mweb.duncit.com' };
    await expect(renderStorePage('/p/kibble', domains)).resolves.toBe(output);
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ url: '/p/kibble', graphqlUrl: GRAPHQL_URL, domains }));
  });
});
