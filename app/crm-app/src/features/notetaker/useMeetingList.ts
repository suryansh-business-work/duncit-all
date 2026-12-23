import { useCallback, useContext, useRef } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import type { NotetakerBucket } from '@/generated/graphql/graphql';
import { CrmAppNotetakerMeetingsDocument } from '@/graphql/notetaker';
import { RefreshSignal, useOnRefreshSignal } from '@/hooks/refreshSignal';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { usePoll } from '@/hooks/usePoll';
import { gqlRequest } from '@/services/graphql.client';
import { LIVE_POLL_MS } from './meetingRules';

interface Options {
  /** One tab of the list; every meeting when left out (a lead's Meetings tab). */
  bucket?: NotetakerBucket;
  /** Only this lead's meetings. */
  leadId?: string;
  fallbackError: string;
  scope: string;
}

/**
 * The CRM console's meetings, newest first and read a page at a time. The
 * Live tab is read again every five seconds, so a bot that was let in shows
 * Recording without a pull; a bumped RefreshSignal (the screen came back to
 * the front) reads it again too.
 */
export function useMeetingList({ bucket, leadId, fallbackError, scope }: Readonly<Options>) {
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { notetakerMeetingsTable } = await gqlRequest(CrmAppNotetakerMeetingsDocument, {
        source: 'CRM',
        bucket: bucket ?? null,
        link_entity_id: leadId ?? null,
        query: { page, page_size: pageSize, sort_by: 'created_at', sort_dir: 'desc' },
      });
      return { rows: notetakerMeetingsTable.rows, total: notetakerMeetingsTable.total };
    },
    [bucket, leadId],
  );
  const list = usePagedSearch(fetchPage, { fallbackError, scope });
  const { refresh } = list;
  const polling = bucket === 'LIVE';
  usePoll(refresh, LIVE_POLL_MS, polling, scope);
  useOnRefreshSignal(
    useContext(RefreshSignal),
    useCallback(() => fireAndForget(refresh(), logs.crmApp, scope, 'refresh'), [refresh, scope]),
  );
  // Once the Live tab has shown its meetings, a poll reads them quietly: no skeleton every five seconds.
  const shown = useRef(false);
  if (!list.loading) shown.current = true;
  return { ...list, loading: polling && shown.current ? false : list.loading };
}
