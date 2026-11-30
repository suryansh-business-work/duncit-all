import { useMemo } from 'react';
import type { SocialAccount } from '../../../social-accounts-page/queries';
import { useSocialSetup } from '../../../social-accounts-page/useSocialSetup';
import type { SocialChannel } from '../../channels';

export interface NetworkAccounts {
  /** Every account of the network that is connected, in any state. */
  accounts: SocialAccount[];
  /** The ones that can be posted to; null while nobody has said which. */
  usable: ReadonlySet<string> | null;
  loading: boolean;
  error: unknown;
  reload: () => void;
}

/** An expired account refuses every post until somebody reconnects it. */
export const isUsable = ({ status }: Pick<SocialAccount, 'status'>): boolean => status !== 'EXPIRED';

/** A network's connected accounts, as a campaign on it can use them. */
export function useNetworkAccounts(channel: SocialChannel): NetworkAccounts {
  const { accounts, loading, error, reload } = useSocialSetup();
  return useMemo(() => {
    const own = accounts.filter((account) => account.platform === channel);
    // Accounts from an earlier answer still stand when asking again failed.
    const known = !loading && (accounts.length > 0 || !error);
    return { accounts: own, usable: known ? new Set(own.filter(isUsable).map(({ id }) => id)) : null, loading, error, reload };
  }, [accounts, channel, error, loading, reload]);
}
