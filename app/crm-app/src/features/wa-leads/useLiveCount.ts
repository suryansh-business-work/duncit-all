import { useEffect, useRef, useState } from 'react';
import { toWaFilterInput, type WaLeadFilter } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { CrmAppCountUserLeadsDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

export const COUNT_DEBOUNCE_MS = 500;

interface Counted {
  /** The filter it was counted for. */
  key: string;
  count: number | null;
  error: string | null;
}

/** How many leads a filter being edited matches, counted once the person stops changing it. */
export function useLiveCount(filter: WaLeadFilter, listId: string) {
  const { t } = useTranslation();
  const key = JSON.stringify(toWaFilterInput(filter));
  const [counted, setCounted] = useState<Counted>({ key: '', count: null, error: null });
  const latest = useRef(key);
  const fallback = t('crmApp.common.loadFailed');

  useEffect(() => {
    latest.current = key;
    const advanced = JSON.parse(key) as WaLeadFilter | null;
    if (!advanced) return undefined;
    const count = async () => {
      try {
        const { waCountLeads } = await gqlRequest(CrmAppCountUserLeadsDocument, {
          query: { advanced, list_id: listId || null },
        });
        if (latest.current === key) setCounted({ key, count: waCountLeads, error: null });
      } catch (err) {
        if (latest.current === key)
          setCounted({ key, count: null, error: errorMessage(err, fallback) });
      }
    };
    const timer = setTimeout(
      () => fireAndForget(count(), logs.crmApp, 'crm-app/WaLeadFilter', 'count'),
      COUNT_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [key, listId, fallback]);

  const current = counted.key === key ? counted : null;
  return {
    /** False until there is a finished rule to count by. */
    ready: key !== 'null',
    count: current?.count ?? null,
    error: current?.error ?? null,
  };
}
