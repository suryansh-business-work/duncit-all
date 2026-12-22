import { useQuery } from '@apollo/client/react';
import { createLogger, fireAndForget } from '@duncit/logs';
import { useDebouncedValue } from '@duncit/ui';
import { MIN_SEARCH_CHARS, RECORDS_PER_GROUP, SEARCH_DEBOUNCE_MS } from './constants';
import { GLOBAL_SEARCH } from './queries';
import type { GlobalSearchData } from './types';

const logger = createLogger('portal');

/**
 * The records the server finds for what was typed, once typing has paused.
 * `pending` is true from the first key until the answer is in, so the list can
 * show it is working instead of flashing "no results" between keystrokes.
 */
export function useRecordSearch(text: string, enabled: boolean) {
  const trimmed = text.trim();
  const settled = useDebouncedValue(trimmed, SEARCH_DEBOUNCE_MS);
  const ready = enabled && settled.length >= MIN_SEARCH_CHARS;
  const { data, loading, error, refetch } = useQuery<{ globalSearch: GlobalSearchData }>(GLOBAL_SEARCH, {
    variables: { query: settled, per_group: RECORDS_PER_GROUP },
    skip: !ready,
    // A search is a question about right now: a stale answer from the cache would hide a record that was just added.
    fetchPolicy: 'network-only',
  });
  const waiting = enabled && trimmed.length >= MIN_SEARCH_CHARS && trimmed !== settled;
  return {
    result: ready && settled === trimmed ? (data?.globalSearch ?? null) : null,
    pending: waiting || (ready && loading),
    error: ready && !loading ? (error ?? null) : null,
    retry: () => fireAndForget(refetch(), logger, 'GlobalSearch', 'retryRecords'),
    tooShort: trimmed.length > 0 && trimmed.length < MIN_SEARCH_CHARS,
  };
}
