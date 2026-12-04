import { useCallback } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { TableSortDir } from '@/generated/graphql/graphql';
import { ClubWhatsappCommunicationsDocument } from '@/graphql/club-whatsapp';
import { graphqlRequest } from '@/services/graphql.client';
import { useTablePage, type TablePageState } from './useTablePage';

export type ClubWhatsappLogRow = ResultOf<
  typeof ClubWhatsappCommunicationsDocument
>['clubWhatsappCommunications']['rows'][number];

const PAGE_SIZE = 20;

/** Every WhatsApp message of the club, newest first, from the one communication log — the MUI table's rows. */
export function useClubWhatsappLog(clubId: string): TablePageState<ClubWhatsappLogRow> {
  const fetcher = useCallback(
    (page: number) =>
      graphqlRequest(
        ClubWhatsappCommunicationsDocument,
        {
          clubId,
          query: { page, page_size: PAGE_SIZE, sort_by: 'created_at', sort_dir: TableSortDir.Desc },
        },
        { auth: true },
      ).then((res) => res.clubWhatsappCommunications),
    [clubId],
  );
  return useTablePage(fetcher);
}
