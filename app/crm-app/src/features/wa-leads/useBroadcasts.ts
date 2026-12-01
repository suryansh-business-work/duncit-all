import { useCallback } from 'react';
import { WA_OPS_POLL_MS } from '@duncit/utils';

import type { ListSort } from '@/components/list-controls';
import { useWaTable } from '@/features/wa/useWaTable';
import { CrmAppWaBroadcastsDocument, CrmAppWaRecipientsDocument } from '@/graphql/waBroadcasts';
import { PAGE_SIZE, usePagedSearch } from '@/hooks/usePagedSearch';
import { usePoll } from '@/hooks/usePoll';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { BroadcastRowData, RecipientRowData } from './types';

const NEWEST_FIRST: ListSort = { field: 'created_at', dir: 'desc' };
const LATEST_FIRST: ListSort = { field: 'sent_at', dir: 'desc' };

/** Every bulk send, newest first, read again while one is going out. */
export function useBroadcasts() {
  const { t } = useTranslation();
  const { controls, set, order } = useWaTable(NEWEST_FIRST);
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waBroadcasts } = await gqlRequest(CrmAppWaBroadcastsDocument, {
        input: { ...set, ...order, page, page_size: pageSize },
      });
      return { rows: waBroadcasts.items, total: waBroadcasts.total };
    },
    [set, order],
  );
  const list = usePagedSearch<BroadcastRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WaBroadcasts',
  });
  // Only the first page: re-reading it while the person is further down would jump the list.
  const onFirstPage = list.rows.length <= PAGE_SIZE;
  const running = list.rows.some((row) => row.status === 'RUNNING');
  usePoll(list.refresh, WA_OPS_POLL_MS, running && onFirstPage, 'crm-app/WaBroadcasts');
  return { controls, list, fetchPage };
}

/** Everyone one bulk send covers, latest first. */
export function useRecipients(broadcastId: string) {
  const { t } = useTranslation();
  const { controls, set, order } = useWaTable(LATEST_FIRST);
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waBroadcastRecipients } = await gqlRequest(CrmAppWaRecipientsDocument, {
        id: broadcastId,
        input: { ...set, ...order, page, page_size: pageSize },
      });
      return { rows: waBroadcastRecipients.items, total: waBroadcastRecipients.total };
    },
    [broadcastId, set, order],
  );
  const list = usePagedSearch<RecipientRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WaRecipients',
  });
  return { controls, list, fetchPage };
}
