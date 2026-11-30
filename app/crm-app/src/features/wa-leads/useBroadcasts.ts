import { useCallback, useState } from 'react';
import { WA_OPS_POLL_MS } from '@duncit/utils';

import { CrmAppWaBroadcastsDocument, CrmAppWaRecipientsDocument } from '@/graphql/waBroadcasts';
import { PAGE_SIZE, usePagedSearch } from '@/hooks/usePagedSearch';
import { usePoll } from '@/hooks/usePoll';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { BroadcastRowData, RecipientRowData } from './types';

/** Every bulk send, newest first, read again while one is going out. */
export function useBroadcasts() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waBroadcasts } = await gqlRequest(CrmAppWaBroadcastsDocument, {
        input: {
          search: search.trim() || null,
          page,
          page_size: pageSize,
          sort_by: 'created_at',
          sort_dir: 'desc',
        },
      });
      return { rows: waBroadcasts.items, total: waBroadcasts.total };
    },
    [search],
  );
  const list = usePagedSearch<BroadcastRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WaBroadcasts',
  });
  // Only the first page: re-reading it while the person is further down would jump the list.
  const onFirstPage = list.rows.length <= PAGE_SIZE;
  const running = list.rows.some((row) => row.status === 'RUNNING');
  usePoll(list.refresh, WA_OPS_POLL_MS, running && onFirstPage, 'crm-app/WaBroadcasts');
  return { search, setSearch, list };
}

export const RECIPIENT_STATUSES = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED'] as const;
export type RecipientFilter = (typeof RECIPIENT_STATUSES)[number] | 'ALL';

/** Everyone one bulk send covers, latest first. */
export function useRecipients(broadcastId: string) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<RecipientFilter>('ALL');
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waBroadcastRecipients } = await gqlRequest(CrmAppWaRecipientsDocument, {
        id: broadcastId,
        input: {
          search: search.trim() || null,
          filters: status === 'ALL' ? [] : [{ field: 'status', op: 'eq' as const, value: status }],
          page,
          page_size: pageSize,
          sort_by: 'sent_at',
          sort_dir: 'desc',
        },
      });
      return { rows: waBroadcastRecipients.items, total: waBroadcastRecipients.total };
    },
    [broadcastId, search, status],
  );
  const list = usePagedSearch<RecipientRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WaRecipients',
  });
  return { search, setSearch, status, setStatus, list };
}
