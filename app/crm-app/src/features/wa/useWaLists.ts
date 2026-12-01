import { useMemo } from 'react';

import { CrmAppWaLeadListsDocument } from '@/graphql/waOps';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { WaListRow, WaOption } from './types';

const NO_VARS = {};
const NO_LISTS: readonly WaListRow[] = [];

/** Every lead list, and the manual ones as picker options (the only kind leads are put in by hand). */
export function useWaLists() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useGqlQuery(CrmAppWaLeadListsDocument, NO_VARS, {
    fallbackError: t('crmApp.common.loadFailed'),
  });
  const lists = data?.waLeadLists ?? NO_LISTS;
  const manual = useMemo<WaOption[]>(
    () =>
      lists
        .filter((list) => list.kind === 'MANUAL')
        .map((list) => ({ value: list.id, label: list.name })),
    [lists],
  );
  return { lists, manual, loading, error, loaded: data !== null, refetch };
}
