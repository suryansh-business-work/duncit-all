import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { FOLDER_PARAM, STORE_PARAM, storeFilterOf, type StoreFilter } from './copy';

/**
 * The folder the Media Library has open and the store it is narrowed to, both
 * in the address: a link opens the same place, and Back steps out of a folder.
 */
export function useLibraryLocation() {
  const [params, setParams] = useSearchParams();
  const folderId = params.get(FOLDER_PARAM) || null;
  const store = storeFilterOf(params.get(STORE_PARAM));

  const set = useCallback(
    (key: string, value: string | null) => {
      setParams((current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      });
    },
    [setParams],
  );

  const openFolder = useCallback((id: string | null) => set(FOLDER_PARAM, id), [set]);
  const setStore = useCallback((value: StoreFilter) => set(STORE_PARAM, value === 'all' ? null : value), [set]);

  return { folderId, store, openFolder, setStore };
}
