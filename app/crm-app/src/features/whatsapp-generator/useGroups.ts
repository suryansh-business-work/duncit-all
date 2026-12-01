import { useCallback, useState } from 'react';

import {
  CrmAppWhatsappCommunitiesDocument,
  CrmAppWhatsappGroupsDocument,
} from '@/graphql/whatsappGenerator';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { CommunityRowData, GroupRowData } from './types';
import { useRefreshAfterExtraction } from './useRefreshAfterExtraction';

/** Every group the linked accounts are in, of one account ('' for all) and one community when chosen. */
export function useGroups(communityJid: string | null, account: string) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waGroups } = await gqlRequest(CrmAppWhatsappGroupsDocument, {
        input: {
          search: search.trim() || null,
          page,
          page_size: pageSize,
          community_jid: communityJid,
          account: account || null,
        },
      });
      return { rows: waGroups.items, total: waGroups.total };
    },
    [search, communityJid, account],
  );
  const list = usePagedSearch<GroupRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WhatsAppGroups',
  });
  useRefreshAfterExtraction(list.refresh);
  return { search, setSearch, list };
}

/** Every community the linked accounts are in, of one account when chosen ('' for all). */
export function useCommunities(account: string) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waCommunities } = await gqlRequest(CrmAppWhatsappCommunitiesDocument, {
        input: {
          search: search.trim() || null,
          page,
          page_size: pageSize,
          account: account || null,
        },
      });
      return { rows: waCommunities.items, total: waCommunities.total };
    },
    [search, account],
  );
  const list = usePagedSearch<CommunityRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WhatsAppCommunities',
  });
  useRefreshAfterExtraction(list.refresh);
  return { search, setSearch, list };
}
