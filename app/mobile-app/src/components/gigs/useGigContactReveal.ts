import { useState } from 'react';
import { logs } from '@duncit/logs';
import { parseApiError, type GigContact } from '@duncit/utils';

import { GigJobContactDocument } from '@/graphql/gigs';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * "View contact": any signed-in member may see a poster's contact. It is read
 * on the tap — never shipped with the gig — and the server logs each reveal.
 * mWeb twin: @duncit/gig-jobs useGigContactReveal.
 */
export function useGigContactReveal(jobId: string) {
  const [contact, setContact] = useState<GigContact | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const request = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const result = await graphqlRequest(GigJobContactDocument, { job_id: jobId }, { auth: true });
      setContact(result.gigJobContact);
    } catch (error) {
      // The parsed message (a closed gig, a validation failure) is for the
      // log; the member reads one localized line.
      logs.mobileApp.error('GigJobDetail', 'revealContact', {
        error,
        jobId,
        reason: parseApiError(error),
      });
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return { contact, busy, failed, reveal: () => fireAndForget(request()) };
}
