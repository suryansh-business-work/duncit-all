import { useMutation, useQuery } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import {
  MARKETING_ALERTS,
  MARK_MARKETING_ALERTS_SEEN,
  SAVE_MARKETING_ALERT_PREFS,
  type MarketingAlertFeed,
  type MarketingAlertPrefsInput,
} from './queries';
import { useArrivals } from './useArrivals';

/**
 * How often the bell reads what happened. It goes on reading while the tab is
 * in the background, because that is when somebody needs to hear it.
 */
export const ALERT_POLL_MS = 15_000;

/** What happened lately, told as it happens; read up to, muted and chosen on the server, so it is the same on every device. */
export function useAlerts() {
  const { data, error, refetch } = useQuery<{ marketingAlerts: MarketingAlertFeed }>(MARKETING_ALERTS, { pollInterval: ALERT_POLL_MS });
  const [seenMut] = useMutation<{ markMarketingAlertsSeen: MarketingAlertFeed }>(MARK_MARKETING_ALERTS_SEEN);
  const [saveMut, saveState] = useMutation<{ saveMarketingAlertPrefs: MarketingAlertFeed }>(SAVE_MARKETING_ALERT_PREFS);
  const feed = data?.marketingAlerts;
  useArrivals(feed);

  const then = async (work: () => Promise<unknown>) => {
    try {
      await work();
      await refetch();
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return {
    feed,
    error,
    saving: saveState.loading,
    /** Read up to the newest one on screen: one that arrives meanwhile is still new. */
    markSeen: () => then(() => seenMut({ variables: { up_to: feed?.items[0]?.at ?? null } })),
    save: (input: MarketingAlertPrefsInput) => then(() => saveMut({ variables: { input } })),
  };
}

export type Alerts = ReturnType<typeof useAlerts>;
