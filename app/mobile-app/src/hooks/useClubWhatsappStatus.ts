import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import {
  ClubWhatsappStatusDocument,
  RetryClubWhatsappEventDocument,
} from '@/graphql/club-whatsapp';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { useReloadableQuery } from './useReloadableQuery';

export type ClubWhatsappStatus = ResultOf<
  typeof ClubWhatsappStatusDocument
>['clubWhatsappAutomationStatus'];

/**
 * What is waiting, held back or failed, and when each group may speak again —
 * the MUI StatusCard's read; `retry` sends a failed event again and re-reads.
 */
export function useClubWhatsappStatus(clubId: string, genericError: string) {
  const [status, setStatus] = useState<ClubWhatsappStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const res = await graphqlRequest(ClubWhatsappStatusDocument, { clubId }, { auth: true });
    setStatus(res.clubWhatsappAutomationStatus);
  }, [clubId]);

  const report = (failure: unknown) => setError(toErrorMessage(failure, genericError));
  useReloadableQuery(load, { onError: report });

  const retry = async (eventId: string) => {
    setRetrying(true);
    try {
      await graphqlRequest(RetryClubWhatsappEventDocument, { clubId, eventId }, { auth: true });
      await load();
    } catch (failure) {
      report(failure);
    } finally {
      setRetrying(false);
    }
  };

  return { status, error, retrying, retry };
}
