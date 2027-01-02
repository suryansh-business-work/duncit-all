import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { ToggleSavedPodDocument } from '@/graphql/explore';
import { MySavedPodsDocument } from '@/graphql/saved';
import { graphqlRequest } from '@/services/graphql.client';
import type { SavedSort } from '@/utils/saved-filter';
import { useRefreshRegistration } from '@/components/PullToRefresh';

export type SavedPod = ResultOf<typeof MySavedPodsDocument>['mySavedPods'][number];

const DEBOUNCE_MS = 350;

interface SavedPodsArgs {
  search: string;
  categoryId: string | null;
  sort: SavedSort;
}

/**
 * The viewer's saved pods, driven entirely by the server: a debounced (350ms)
 * search plus the category filter and sort. Mirrors useSearch — request
 * sequencing drops stale responses when the args change mid-flight. `unsave`
 * removes one pod (mWeb twin: useUnsavePod).
 */
export function useSavedPods({ search, categoryId, sort }: SavedPodsArgs) {
  const [pods, setPods] = useState<SavedPod[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>();
  const seq = useRef(0);
  const trimmed = search.trim();

  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const requestId = ++seq.current;
    setIsLoading(true);
    const timer = setTimeout(() => {
      graphqlRequest(
        MySavedPodsDocument,
        { search: trimmed || null, categoryId, sort },
        { auth: true },
      )
        .then((data) => {
          if (seq.current !== requestId) return;
          setPods(data.mySavedPods);
          setError(undefined);
          setIsLoading(false);
        })
        .catch((err) => {
          if (seq.current !== requestId) return;
          setError(err);
          setIsLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed, categoryId, sort, attempt]);

  useRefreshRegistration(refetch);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [unsaveFailed, setUnsaveFailed] = useState(false);

  // The server's mutation is a toggle, so a pod already removed elsewhere comes
  // back saved — it is toggled once more, and the intent (not saved) holds.
  const unsave = useCallback(async (podDocId: string) => {
    setBusyId(podDocId);
    setUnsaveFailed(false);
    const toggle = () => graphqlRequest(ToggleSavedPodDocument, { podDocId }, { auth: true });
    try {
      const first = await toggle();
      if (first.toggleSavedPod.saved) await toggle();
      setPods((current) => current.filter((pod) => pod.id !== podDocId));
    } catch {
      setUnsaveFailed(true);
    } finally {
      setBusyId(null);
    }
  }, []);

  return { pods, isLoading, error, unsave, busyId, unsaveFailed };
}
