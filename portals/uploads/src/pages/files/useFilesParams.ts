import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import type { MediaStore } from '@duncit/gql-types';

/** The store filter both views share: every store, or one. */
export type StoreFilter = 'ALL' | MediaStore;
export const STORE_FILTERS: readonly StoreFilter[] = ['ALL', 'IMAGEKIT', 'VPS'];

/** Query keys, so a reload or a shared link opens the same store and folder. */
export const STORE_PARAM = 'store';
export const PATH_PARAM = 'path';
/** The file manager's root folder. */
export const ROOT_PATH = '/';

/** A `?store=` value as a known filter; anything else is every store. */
export function parseStore(raw: string | null): StoreFilter {
  return STORE_FILTERS.find((store) => store === raw) ?? 'ALL';
}

/** The store as the API takes it: null for every store. */
export const storeVariable = (store: StoreFilter): MediaStore | null => (store === 'ALL' ? null : store);

/**
 * The Files page's URL state — the store filter and the file manager's folder.
 * Writes REPLACE the history entry, like the view switch: they are views of
 * the page, not places to go Back through.
 */
export function useFilesParams() {
  const [params, setParams] = useSearchParams();
  const store = parseStore(params.get(STORE_PARAM));
  const path = params.get(PATH_PARAM) || ROOT_PATH;
  const write = useCallback(
    (key: string, value: string, fallback: string) => {
      const updated = new URLSearchParams(params);
      if (value === fallback) updated.delete(key);
      else updated.set(key, value);
      setParams(updated, { replace: true });
    },
    [params, setParams],
  );
  const setStore = useCallback((next: StoreFilter) => write(STORE_PARAM, next, 'ALL'), [write]);
  const setPath = useCallback((next: string) => write(PATH_PARAM, next, ROOT_PATH), [write]);
  return { store, setStore, path, setPath };
}
