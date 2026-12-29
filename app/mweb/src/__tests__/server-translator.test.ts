/**
 * The translator behind the mWeb HTML server's meta tags: it downloads only
 * mWeb's own copy, and still reads an API too old to narrow the catalogue.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const LOCALES = { publicLocales: [{ code: 'hi-IN', is_default: true, is_active: true }] };
const ROWS = { publicTranslations: [{ key: 'mweb.meta.probe', value: 'शीर्षक' }] };
const reply = (body: unknown) => ({ ok: true, json: async () => body }) as Response;

const sent = (fetchMock: ReturnType<typeof vi.fn>, call: number) =>
  JSON.parse(String((fetchMock.mock.calls[call][1] as RequestInit).body));

async function translator(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  // Read afresh: the module keeps both the API address and its built translator.
  const { getTranslator } = await import('../../server/i18n');
  return getTranslator();
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('GRAPHQL_URL', 'http://api.test/graphql');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('getTranslator', () => {
  it('asks only for the mweb namespace', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply({ data: LOCALES }))
      .mockResolvedValue(reply({ data: ROWS }));

    const t = await translator(fetchMock);

    expect(t.t('mweb.meta.probe')).toBe('शीर्षक');
    expect(sent(fetchMock, 1).variables).toEqual({ locale: 'hi-IN', namespaces: ['mweb'] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('asks an API that refuses the narrowed query for the whole catalogue', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply({ data: LOCALES }))
      .mockResolvedValueOnce(reply({ errors: [{ message: 'Unknown argument' }] }))
      .mockResolvedValue(reply({ data: ROWS }));

    const t = await translator(fetchMock);

    expect(t.t('mweb.meta.probe')).toBe('शीर्षक');
    expect(sent(fetchMock, 2).variables).toEqual({ locale: 'hi-IN' });
  });
});
