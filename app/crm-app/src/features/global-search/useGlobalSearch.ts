import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { MIN_SEARCH_CHARS, RECORDS_PER_GROUP, SEARCH_DEBOUNCE_MS } from '@duncit/utils';

import { CrmAppGlobalSearchAiDocument, CrmAppGlobalSearchDocument } from '@/graphql/globalSearch';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { useDebouncedValue } from '@/screens/lead/tabs/TabsBDebounce';

export type SearchMode = 'search' | 'ai';
export type SearchGroup = NonNullable<
  ResultOf<typeof CrmAppGlobalSearchDocument>['globalSearch']
>['groups'][number];

/** Records for the plain search (typing settles first), or for one question the person sent to the AI. */
export function useGlobalSearch(mode: SearchMode, text: string) {
  const { t } = useTranslation();
  const [asked, setAsked] = useState('');
  const typed = text.trim();
  const settled = useDebouncedValue(typed, SEARCH_DEBOUNCE_MS);
  // Emptying the box hides the old results at once, not after the typing has settled.
  const plainReady =
    mode === 'search' && settled.length >= MIN_SEARCH_CHARS && typed.length >= MIN_SEARCH_CHARS;
  const aiReady = mode === 'ai' && asked.length > 0;
  const plain = useGqlQuery(
    CrmAppGlobalSearchDocument,
    { query: settled, per_group: RECORDS_PER_GROUP },
    { skip: !plainReady, fallbackError: t('shell.globalSearch.error') },
  );
  const ai = useGqlQuery(
    CrmAppGlobalSearchAiDocument,
    { question: asked, per_group: RECORDS_PER_GROUP },
    { skip: !aiReady, fallbackError: t('shell.globalSearch.aiError') },
  );
  const ask = useCallback(() => setAsked(typed), [typed]);
  const active = mode === 'ai' ? ai : plain;
  const ready = mode === 'ai' ? aiReady : plainReady;
  const aiAnswer = ready && mode === 'ai' ? ai.data?.globalSearchAi : undefined;
  const found = aiAnswer ?? (ready && mode === 'search' ? plain.data?.globalSearch : undefined);
  const groups: SearchGroup[] = found?.groups ?? [];
  return {
    groups,
    failed: found?.failed ?? 0,
    summary: aiAnswer?.summary ?? null,
    interpreted: aiAnswer?.interpreted ?? [],
    loading: ready && active.loading,
    error: ready ? active.error : null,
    retry: active.refetch,
    answered: found !== undefined,
    tooShort: mode === 'search' && typed.length > 0 && typed.length < MIN_SEARCH_CHARS,
    waiting: mode === 'search' && typed.length >= MIN_SEARCH_CHARS && typed !== settled,
    ask,
    asked,
  };
}
