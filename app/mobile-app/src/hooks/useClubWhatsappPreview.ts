import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { ClubWhatsappPreviewDocument, SendClubWhatsappTestDocument } from '@/graphql/club-whatsapp';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { useReloadableQuery } from './useReloadableQuery';

export type ClubWhatsappPreview = ResultOf<
  typeof ClubWhatsappPreviewDocument
>['clubWhatsappPreview'];

/** How the last test went: posted, or refused with the server's reason. */
export interface ClubWhatsappTestResult {
  ok: boolean;
  reason: string;
}

/**
 * The announcement and the welcome as they would be posted now, and a test
 * into the primary group — the MUI PreviewCard's read and mutation (rule 27).
 */
export function useClubWhatsappPreview(clubId: string, genericError: string) {
  const [preview, setPreview] = useState<ClubWhatsappPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<ClubWhatsappTestResult | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await graphqlRequest(ClubWhatsappPreviewDocument, { clubId }, { auth: true });
    setPreview(res.clubWhatsappPreview);
  }, [clubId]);

  const { isLoading } = useReloadableQuery(load, {
    onError: (failure) => setError(toErrorMessage(failure, genericError)),
  });

  const sendTest = async () => {
    setSending(true);
    try {
      const res = await graphqlRequest(SendClubWhatsappTestDocument, { clubId }, { auth: true });
      const row = res.sendClubWhatsappTest;
      setResult(
        row?.status === 'SENT' ? { ok: true, reason: '' } : { ok: false, reason: row?.error ?? '' },
      );
    } catch (failure) {
      setResult({ ok: false, reason: toErrorMessage(failure, genericError) });
    } finally {
      setSending(false);
    }
  };

  return { preview, isLoading, error, sending, result, sendTest };
}
