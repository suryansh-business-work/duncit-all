import { useEffect, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import type { CampaignPostValues } from '../post-values';

type Client = ReturnType<typeof useApolloClient>;

/** Makes a post of something that has to be read first. Only what was picked last counts, and nothing once the dialog is closed. */
export function useMakePost(onPick: (post: CampaignPostValues) => void) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);

  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  /** `read` answers nothing for something that is no longer there. */
  const make = async (read: (client: Client) => Promise<CampaignPostValues | null>): Promise<void> => {
    turn.current += 1;
    const mine = turn.current;
    setBusy(true);
    setError(null);
    const [post, failure] = await read(client).then(
      (found) => [found, null] as const,
      (problem: unknown) => [null, problem] as const,
    );
    if (turn.current !== mine) return;
    setBusy(false);
    if (post) onPick(post);
    else setError(parseApiError(failure, t('marketing.campaigns.social.source.gone')));
  };

  return { make, busy, error };
}
