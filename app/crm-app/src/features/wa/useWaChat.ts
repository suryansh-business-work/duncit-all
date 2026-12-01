import { useCallback, useState } from 'react';

import { CrmAppWaMessagesDocument, CrmAppWaSyncMessagesDocument } from '@/graphql/waOps';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { WaMessage } from './types';
import { useWaAction } from './useWaAction';

export type WaChatScope = 'DIRECT' | 'GROUPS';

/** Each message once, newest first: one that arrived meanwhile shifts the pages. */
export function uniqueMessages(rows: readonly WaMessage[]): WaMessage[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

/** One person's messages in one scope, newest first, older ones page by page; sync reads WhatsApp again. */
export function useWaChat(phone: string) {
  const { t } = useTranslation();
  const [scope, setScope] = useState<WaChatScope>('DIRECT');
  const [status, setStatus] = useState<string | null>(null);
  const { run, busy, error } = useWaAction('WaChat');
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waMessages } = await gqlRequest(CrmAppWaMessagesDocument, {
        phone,
        scope,
        page,
        page_size: pageSize,
      });
      return { rows: waMessages.items, total: waMessages.total };
    },
    [phone, scope],
  );
  const list = usePagedSearch<WaMessage>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WaChat',
  });
  const { refresh } = list;

  const sync = useCallback(
    () =>
      run('sync', async () => {
        const { waSyncMessages: count } = await gqlRequest(CrmAppWaSyncMessagesDocument, { phone });
        setStatus(count > 0 ? t('crmWaGen.chat.synced', { count }) : t('crmWaGen.chat.nothingNew'));
        await refresh();
      }),
    [run, phone, refresh, t],
  );

  return {
    scope,
    setScope,
    messages: uniqueMessages(list.rows),
    loading: list.loading,
    error: list.error,
    syncError: error,
    hasOlder: list.hasMore,
    loadOlder: list.loadMore,
    refresh,
    sync,
    syncing: busy === 'sync',
    status,
    setStatus,
  };
}
