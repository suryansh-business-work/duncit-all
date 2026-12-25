import { useEffect, useMemo, useRef, useState } from 'react';
import { createLogger } from '@duncit/logs';
import { useDebouncedValue } from '@duncit/ui';
import { MIN_SEARCH_CHARS } from './constants';
import { useSearchExtraSource, type SearchExtraHit } from './search-extra';
import type { ResultSection } from './sections';

const logger = createLogger('portal');

/** Shorter than the records' pause: this section has one quick query behind it. */
export const EXTRA_SEARCH_DEBOUNCE_MS = 150;

interface Answer {
  text: string;
  hits: SearchExtraHit[];
  failed: boolean;
}

export interface ExtraSearch {
  section: ResultSection | null;
  pending: boolean;
  /** What to say when the console's search failed. */
  error: string | null;
  retry: () => void;
}

/** The console's own section for what was typed. Nothing at all when the console offers none. */
export function useExtraSearch(text: string, enabled: boolean): ExtraSearch {
  const source = useSearchExtraSource();
  const latest = useRef(source);
  latest.current = source;
  const sourceId = source?.id;
  const trimmed = text.trim();
  const settled = useDebouncedValue(trimmed, EXTRA_SEARCH_DEBOUNCE_MS);
  const ready = enabled && sourceId !== undefined && settled.length >= MIN_SEARCH_CHARS;
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    // `ready` already says there is a source; asking again narrows the type.
    const current = latest.current;
    if (!ready || !current) return undefined;
    let live = true;
    current.search(settled).then(
      (hits) => {
        if (live) setAnswer({ text: settled, hits, failed: false });
      },
      (error: unknown) => {
        // Never the typed text: it can hold a person's name or number.
        logger.warn('GlobalSearch', 'extraSearch', { source: current.id, message: String(error) });
        if (live) setAnswer({ text: settled, hits: [], failed: true });
      },
    );
    return () => {
      live = false;
    };
  }, [ready, settled, attempt, sourceId]);

  const current = enabled && answer?.text === trimmed ? answer : null;
  const heading = source?.heading ?? '';
  const failedMessage = source?.failedMessage ?? null;
  // One object per answer: a new one every render would put the arrow keys back on the first row.
  const section = useMemo<ResultSection | null>(
    () =>
      current && current.hits.length > 0
        ? {
            id: `extra-${sourceId}`,
            heading,
            options: current.hits.map((hit) => ({ ...hit, kind: 'record', id: `${sourceId}:${hit.id}`, portal: null, url: '' })),
          }
        : null,
    [current, sourceId, heading],
  );

  return {
    section,
    pending: enabled && sourceId !== undefined && trimmed.length >= MIN_SEARCH_CHARS && !current,
    error: current?.failed ? failedMessage : null,
    retry: () => {
      setAnswer(null);
      setAttempt((count) => count + 1);
    },
  };
}
