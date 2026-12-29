import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { catalogueNamespaces, createNamespaceNeeds, type FlatCatalogue } from '@duncit/i18n';

import { PUBLIC_NAMESPACE_TRANSLATIONS, PUBLIC_TRANSLATIONS } from './queries';

interface CatalogueData {
  publicTranslations: { key: string; value: string }[];
}

interface ServerCatalogue {
  server: FlatCatalogue;
  /** Told each key read, so a namespace outside the fallback is fetched too. */
  noteKey: (key: string) => void;
}

/**
 * The server's text for this surface: the namespaces its fallback ships, plus
 * any other one a screen turns out to read. Against a server too old to narrow
 * the catalogue, the whole of it is fetched as before.
 */
export function useServerCatalogue(fallback: FlatCatalogue, locale: string, skip: boolean): ServerCatalogue {
  const shipped = useMemo(() => catalogueNamespaces(fallback), [fallback]);
  const [extra, setExtra] = useState<string[]>([]);
  const noteKey = useMemo(
    () =>
      createNamespaceNeeds(shipped, (needed) =>
        setExtra((held) => [...new Set([...held, ...needed])].sort((a, b) => a.localeCompare(b))),
      ),
    [shipped],
  );

  const base = useQuery<CatalogueData>(PUBLIC_NAMESPACE_TRANSLATIONS, {
    variables: { locale, namespaces: shipped },
    fetchPolicy: 'cache-first',
    skip,
  });
  const more = useQuery<CatalogueData>(PUBLIC_NAMESPACE_TRANSLATIONS, {
    variables: { locale, namespaces: extra },
    fetchPolicy: 'cache-first',
    skip: skip || extra.length === 0,
  });
  const whole = useQuery<CatalogueData>(PUBLIC_TRANSLATIONS, {
    variables: { locale },
    fetchPolicy: 'cache-first',
    skip: skip || !base.error,
  });

  const baseRows = base.data ?? whole.data;
  // The earlier rows stay on screen while a wider list is on its way.
  const moreRows = more.data ?? more.previousData;
  const server = useMemo(() => {
    const entries: FlatCatalogue = {};
    for (const rows of [baseRows, moreRows]) {
      for (const row of rows?.publicTranslations ?? []) entries[row.key] = row.value;
    }
    return entries;
  }, [baseRows, moreRows]);

  return { server, noteKey };
}
