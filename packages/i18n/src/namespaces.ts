/**
 * Which parts of the server catalogue a surface downloads.
 *
 * A key's first segment is its namespace (`mweb`, `shell`, `tech`). A surface
 * asks for the namespaces its bundled fallback has, and for any other one the
 * first time something on screen reads a key from it, so no screen is left
 * showing a key it did not think to list.
 */
import type { FlatCatalogue } from './catalogue';
import type { Translator } from './translator';

export const keyNamespace = (key: string): string => {
  const dot = key.indexOf('.');
  return dot < 0 ? key : key.slice(0, dot);
};

/** The namespaces of a catalogue, sorted so the same set is the same request. */
export function catalogueNamespaces(catalogue: FlatCatalogue): string[] {
  return [...new Set(Object.keys(catalogue).map(keyNamespace))].sort((a, b) => a.localeCompare(b));
}

/**
 * Watches the keys being read and reports each namespace outside `known` once.
 * Reports are gathered for a microtask, so one screen's lookups arrive together
 * and after the render that made them.
 */
export function createNamespaceNeeds(
  known: readonly string[],
  onNeed: (namespaces: string[]) => void,
): (key: string) => void {
  const seen = new Set(known);
  let pending: string[] = [];
  const report = () => {
    const batch = pending;
    pending = [];
    onNeed(batch);
  };
  return (key) => {
    const namespace = keyNamespace(key);
    if (seen.has(namespace)) return;
    seen.add(namespace);
    pending.push(namespace);
    if (pending.length === 1) queueMicrotask(report);
  };
}

/** The translator's lookups with every key passed to `onRead` first. */
export function noteReads(translator: Translator, onRead: (key: string) => void): Translator {
  return {
    ...translator,
    t: (key, options) => {
      onRead(key);
      return translator.t(key, options);
    },
    has: (key) => {
      onRead(key);
      return translator.has(key);
    },
  };
}

interface CatalogueRow {
  key: string;
  value: string;
}

export interface CatalogueSource {
  /** The server's rows for these namespaces. */
  some: (locale: string, namespaces: string[]) => Promise<readonly CatalogueRow[]>;
  /** Every row, for a server too old to narrow the list. */
  whole: (locale: string) => Promise<readonly CatalogueRow[]>;
}

export interface CatalogueLoader {
  /** The catalogue for a locale: the namespaces needed so far. */
  load: (locale: string) => Promise<FlatCatalogue>;
  /** Tell it each key read; a new namespace is fetched and handed to `onMore`. */
  noteKey: (key: string) => void;
}

const toCatalogue = (rows: readonly CatalogueRow[]): FlatCatalogue => {
  const catalogue: FlatCatalogue = {};
  for (const row of rows) catalogue[row.key] = row.value;
  return catalogue;
};

interface LoaderOptions {
  fallback: FlatCatalogue;
  source: CatalogueSource;
  onMore: (locale: string, rows: FlatCatalogue) => void;
  onError: (error: unknown) => void;
}

/**
 * `createNamespaceNeeds` for a surface that holds its own catalogue (the native
 * apps), rather than one that leaves it to a query cache.
 */
export function createCatalogueLoader({ fallback, source, onMore, onError }: LoaderOptions): CatalogueLoader {
  const wanted = new Set(catalogueNamespaces(fallback));
  let current: string | null = null;

  const read = async (locale: string, namespaces: string[]): Promise<FlatCatalogue> => {
    try {
      return toCatalogue(await source.some(locale, namespaces));
    } catch {
      return toCatalogue(await source.whole(locale));
    }
  };

  const fetchMore = async (needed: string[]) => {
    for (const namespace of needed) wanted.add(namespace);
    const locale = current;
    // Nothing loaded yet: the first load will ask for these too.
    if (locale === null) return;
    onMore(locale, await read(locale, needed));
  };

  return {
    load: async (locale) => {
      current = locale;
      const asked = [...wanted];
      const rows = await read(locale, asked);
      // Keys read while that was on its way belong to this catalogue as well.
      const late = [...wanted].filter((namespace) => !asked.includes(namespace));
      return late.length === 0 ? rows : { ...rows, ...(await read(locale, late)) };
    },
    noteKey: createNamespaceNeeds([...wanted], (needed) => {
      fetchMore(needed).catch(onError);
    }),
  };
}
