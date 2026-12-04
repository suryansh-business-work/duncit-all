import { useCallback, useEffect, useState } from 'react';
import { useDebouncedValue } from '@duncit/ui';
import { parseJson } from '../registry';

/** Unsaved work kept in this browser, so a reload or a crash does not take it. Nothing is sent: saving is the person's. */
export interface LocalDraft<V> {
  /** The version of the record it was written on. */
  version: number;
  saved_at: string;
  values: V;
}

export const AUTOSAVE_MS = 1_000;

const keyOf = (id: string): string => `duncit.marketing.${id}`;

function read<V>(id: string): LocalDraft<V> | null {
  try {
    return parseJson<LocalDraft<V> | null>(localStorage.getItem(keyOf(id)), null);
  } catch {
    // Storage is switched off: there is nothing to bring back.
    return null;
  }
}

function write(id: string, draft: LocalDraft<unknown> | null): void {
  try {
    if (draft) localStorage.setItem(keyOf(id), JSON.stringify(draft));
    else localStorage.removeItem(keyOf(id));
  } catch {
    // Storage is switched off or full: the work is still on the page.
  }
}

interface Args<V> {
  /** Names the record: one draft is kept for each. */
  id: string;
  version: number;
  values: V;
  dirty: boolean;
}

/** Keeps what is being written a second after the last change, and offers what was kept on an earlier visit. */
export function useLocalDraft<V>({ id, version, values, dirty }: Readonly<Args<V>>) {
  const [found, setFound] = useState<LocalDraft<V> | null>(() => read<V>(id));
  const json = dirty ? JSON.stringify(values) : '';
  const settled = useDebouncedValue(json, AUTOSAVE_MS);

  // `settled` lags a second behind: right after a save the work is clean and the
  // version moves on, so the old text must not be written back under the new version.
  useEffect(() => {
    if (settled && dirty) write(id, { version, saved_at: new Date().toISOString(), values: parseJson<unknown>(settled, null) });
  }, [id, settled, version, dirty]);

  const forget = useCallback(() => {
    write(id, null);
    setFound(null);
  }, [id]);

  /** It was taken over, and stays kept until it is saved. */
  const take = useCallback(() => setFound(null), []);

  return { found, take, forget };
}
