// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { FlatCatalogue } from '@duncit/i18n';

const { useQueryMock } = vi.hoisted(() => ({ useQueryMock: vi.fn() }));

vi.mock('@apollo/client', () => ({ gql: (strings: TemplateStringsArray) => strings }));
vi.mock('@apollo/client/react', () => ({ useQuery: useQueryMock }));

const { PUBLIC_NAMESPACE_TRANSLATIONS, PUBLIC_TRANSLATIONS } = await import('../src/useTranslation');
const { useServerCatalogue } = await import('../src/useTranslation/useServerCatalogue');

const FALLBACK: FlatCatalogue = { 'shell.nav.back': 'Back', 'mweb.home.title': 'Home' };
const SERVER: Record<string, string> = {
  'mweb.home.title': 'Server home',
  'shell.nav.back': 'Server back',
  'crm.lead.name': 'Server lead',
  'hr.leave.title': 'Server leave',
};

interface Options {
  variables: { locale: string; namespaces?: string[] };
  skip?: boolean;
}

const rowsFor = (namespaces?: string[]) =>
  Object.entries(SERVER)
    .filter(([key]) => !namespaces || namespaces.includes(key.split('.')[0]))
    .map(([key, value]) => ({ key, value }));

/** A server that answers both documents, unless told the narrowed one fails. */
function serve({ tooOld = false, pending = [] as string[] } = {}) {
  const previous = new Map<string, unknown>();
  useQueryMock.mockImplementation((document: unknown, options: Options) => {
    if (options.skip) return { data: undefined };
    if (document === PUBLIC_TRANSLATIONS) return { data: { publicTranslations: rowsFor() } };
    if (document !== PUBLIC_NAMESPACE_TRANSLATIONS) throw new Error('unexpected query');
    if (tooOld) return { data: undefined, error: new Error('Unknown argument "namespaces"') };
    const asked = options.variables.namespaces ?? [];
    const slot = asked.includes('mweb') ? 'base' : 'more';
    if (asked.some((namespace) => pending.includes(namespace))) return { data: undefined, previousData: previous.get(slot) };
    const data = { publicTranslations: rowsFor(asked) };
    previous.set(slot, data);
    return { data };
  });
}

const asked = () =>
  useQueryMock.mock.calls
    .filter(([, options]) => !(options as Options).skip)
    .map(([, options]) => (options as Options).variables.namespaces?.join('+') ?? 'whole');

const read = async (noteKey: (key: string) => void, key: string) => {
  await act(async () => noteKey(key));
};

// Braces matter: a function returned from beforeEach is run as the test's cleanup.
beforeEach(() => {
  useQueryMock.mockReset();
});

describe('useServerCatalogue', () => {
  it('asks only for the namespaces the fallback ships', () => {
    serve();
    const { result } = renderHook(() => useServerCatalogue(FALLBACK, 'en', false));

    expect(result.current.server).toEqual({ 'mweb.home.title': 'Server home', 'shell.nav.back': 'Server back' });
    expect(new Set(asked())).toEqual(new Set(['mweb+shell']));
  });

  it('fetches a namespace outside the fallback the first time it is read, and keeps both', async () => {
    serve();
    const { result } = renderHook(() => useServerCatalogue(FALLBACK, 'en', false));

    await read(result.current.noteKey, 'shell.nav.back');
    expect(asked()).not.toContain('crm');

    await read(result.current.noteKey, 'crm.lead.name');
    expect(result.current.server['crm.lead.name']).toBe('Server lead');
    expect(result.current.server['mweb.home.title']).toBe('Server home');

    await read(result.current.noteKey, 'hr.leave.title');
    expect(asked()).toContain('crm+hr');
    expect(result.current.server['hr.leave.title']).toBe('Server leave');
  });

  it('keeps the earlier extra rows on screen while a wider list is loading', async () => {
    serve({ pending: ['hr'] });
    const { result } = renderHook(() => useServerCatalogue(FALLBACK, 'en', false));

    await read(result.current.noteKey, 'crm.lead.name');
    await read(result.current.noteKey, 'hr.leave.title');

    expect(result.current.server['crm.lead.name']).toBe('Server lead');
    expect(result.current.server['hr.leave.title']).toBeUndefined();
  });

  it('takes the whole catalogue from a server too old to narrow it', () => {
    serve({ tooOld: true });
    const { result } = renderHook(() => useServerCatalogue(FALLBACK, 'en', false));

    expect(result.current.server).toEqual(SERVER);
    expect(asked()).toContain('whole');
  });

  it('asks for nothing until the locale is known', () => {
    serve();
    const { result } = renderHook(() => useServerCatalogue(FALLBACK, 'en', true));

    expect(result.current.server).toEqual({});
    expect(asked()).toEqual([]);
  });
});
