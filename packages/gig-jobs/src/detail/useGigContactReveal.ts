import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { fireAndForget } from '@duncit/logs';
import { parseApiError, type GigContact } from '@duncit/utils';
import { GIG_JOB_CONTACT } from '../documents';
import { useGigSurface } from '../GigSurfaceProvider';

/**
 * "View contact": any signed-in member may see a poster's contact. It is read
 * on the tap — never shipped with the gig — and the server logs each reveal,
 * so it always goes to the network. Native twin: useGigContactReveal.
 */
export function useGigContactReveal(jobId: string) {
  const { logger } = useGigSurface();
  const client = useApolloClient();
  const [contact, setContact] = useState<GigContact | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const request = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const { data } = await client.query({
        query: GIG_JOB_CONTACT,
        variables: { job_id: jobId },
        fetchPolicy: 'network-only',
      });
      if (!data) throw new Error('gigJobContact returned no data');
      setContact(data.gigJobContact);
    } catch (error) {
      // The parsed cause (a closed gig, a validation failure) is for the log;
      // the member reads one localized line.
      logger.error('gig-detail', 'revealContact', { error, jobId, reason: parseApiError(error) });
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const reveal = () => fireAndForget(request(), logger, 'gig-detail', 'revealContact');

  return { contact, busy, failed, reveal };
}
