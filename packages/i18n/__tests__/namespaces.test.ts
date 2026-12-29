import { describe, expect, it, vi } from 'vitest';

import {
  catalogueNamespaces,
  createCatalogueLoader,
  createNamespaceNeeds,
  createTranslator,
  keyNamespace,
  noteReads,
} from '../src';

const nextTurn = () => new Promise<void>((resolve) => queueMicrotask(resolve));

describe('keyNamespace', () => {
  it('is the first segment, and the whole key when there is only one', () => {
    expect(keyNamespace('mweb.home.title')).toBe('mweb');
    expect(keyNamespace('plain')).toBe('plain');
  });
});

describe('catalogueNamespaces', () => {
  it('lists each namespace once, in a stable order', () => {
    expect(catalogueNamespaces({ 'tech.a': 'A', 'mweb.b': 'B', 'mweb.c.d': 'C' })).toEqual(['mweb', 'tech']);
    expect(catalogueNamespaces({})).toEqual([]);
  });
});

describe('createNamespaceNeeds', () => {
  it('reports the unknown namespaces of one turn together, each only once', async () => {
    const onNeed = vi.fn();
    const note = createNamespaceNeeds(['mweb'], onNeed);

    note('mweb.home.title');
    note('crm.lead.name');
    note('crm.lead.city');
    note('tech.page.title');
    expect(onNeed).not.toHaveBeenCalled();

    await nextTurn();
    expect(onNeed.mock.calls).toEqual([[['crm', 'tech']]]);

    note('crm.lead.name');
    note('hr.leave.title');
    await nextTurn();
    expect(onNeed.mock.calls[1]).toEqual([['hr']]);
    expect(onNeed).toHaveBeenCalledTimes(2);
  });
});

describe('noteReads', () => {
  it('passes each looked-up key on and answers as the translator would', () => {
    const read: string[] = [];
    const translator = noteReads(createTranslator({ locale: 'en', fallback: { 'a.b': 'B {name}' } }), (key) => read.push(key));

    expect(translator.t('a.b', { vars: { name: 'Asha' } })).toBe(
      createTranslator({ locale: 'en', fallback: { 'a.b': 'B {name}' } }).t('a.b', { vars: { name: 'Asha' } }),
    );
    expect(translator.has('x.y')).toBe(false);
    expect(translator.locale).toBe('en');
    expect(read).toEqual(['a.b', 'x.y']);
  });
});

describe('createCatalogueLoader', () => {
  const SERVER: Record<string, string> = { 'mweb.a': 'A', 'crm.b': 'B', 'hr.c': 'C' };
  const rows = (namespaces?: string[]) =>
    Object.entries(SERVER)
      .filter(([key]) => !namespaces || namespaces.includes(keyNamespace(key)))
      .map(([key, value]) => ({ key, value }));

  const setup = () => {
    const source = {
      some: vi.fn(async (_locale: string, namespaces: string[]) => rows(namespaces)),
      whole: vi.fn(async (_locale: string) => rows()),
    };
    const onMore = vi.fn();
    const onError = vi.fn();
    const loader = createCatalogueLoader({ fallback: { 'mweb.a': 'bundled' }, source, onMore, onError });
    return { source, onMore, onError, loader };
  };
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  it('loads the fallback’s namespaces, then each new one as it is read', async () => {
    const { source, onMore, loader } = setup();

    await expect(loader.load('hi')).resolves.toEqual({ 'mweb.a': 'A' });
    loader.noteKey('mweb.a');
    loader.noteKey('crm.b');
    await settle();

    expect(source.some.mock.calls).toEqual([['hi', ['mweb']], ['hi', ['crm']]]);
    expect(onMore).toHaveBeenCalledWith('hi', { 'crm.b': 'B' });
    await expect(loader.load('en')).resolves.toEqual({ 'mweb.a': 'A', 'crm.b': 'B' });
    expect(source.whole).not.toHaveBeenCalled();
  });

  it('keeps a namespace read before the first load for that load', async () => {
    const { source, onMore, loader } = setup();

    loader.noteKey('hr.c');
    await settle();
    expect(source.some).not.toHaveBeenCalled();

    await expect(loader.load('hi')).resolves.toEqual({ 'mweb.a': 'A', 'hr.c': 'C' });
    expect(onMore).not.toHaveBeenCalled();
  });

  it('adds a namespace read while the load was on its way', async () => {
    const { source, loader } = setup();
    source.some.mockImplementationOnce(async () => {
      loader.noteKey('crm.b');
      await settle();
      return rows(['mweb']);
    });

    await expect(loader.load('hi')).resolves.toEqual({ 'mweb.a': 'A', 'crm.b': 'B' });
  });

  it('takes the whole catalogue from a server that refuses the narrowed one', async () => {
    const { source, loader } = setup();
    source.some.mockRejectedValue(new Error('Unknown argument'));

    await expect(loader.load('hi')).resolves.toEqual(SERVER);
  });

  it('fails a load, and reports a later namespace, when the server cannot be read at all', async () => {
    const { source, onMore, onError, loader } = setup();
    await loader.load('hi');
    source.some.mockRejectedValue(new Error('offline'));
    source.whole.mockRejectedValue(new Error('offline'));

    loader.noteKey('crm.b');
    await settle();
    expect(onError).toHaveBeenCalledWith(new Error('offline'));
    expect(onMore).not.toHaveBeenCalled();
    await expect(loader.load('hi')).rejects.toThrow('offline');
  });
});
