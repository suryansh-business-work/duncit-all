import type { ReactNode } from 'react';
import { Spinner } from 'tamagui';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueSetup, type SetupConfig, type SetupVenue } from '@/hooks/useVenueSetup';
import type { VenueSetupInput } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';

export interface LoadedSetup {
  venue: SetupVenue;
  config: SetupConfig;
  save: (input: VenueSetupInput) => Promise<void>;
}

interface Props {
  venueId: string;
  testID: string;
  children: (setup: LoadedSetup) => ReactNode;
}

/**
 * The picked venue's setup and the catalogue, loaded before a setup card
 * draws — the RN twin of VenueSetupEditor's loading and "could not load" states,
 * with Try again here because a phone has no reload button.
 */
export function VenueSetupBody({ venueId, testID, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { venue, config, isLoading, error, refetch, save } = useVenueSetup(venueId);

  if (isLoading) {
    return (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        testID={`${testID}-loading`}
        color="$primary"
      />
    );
  }
  if (error || !venue || !config) {
    return (
      <LoadErrorNotice
        testID={`${testID}-load-error`}
        message={error ?? t('partners.venueSetup.loadFailed')}
        onRetry={() => fireAndForget(refetch())}
      />
    );
  }
  return <>{children({ venue, config, save })}</>;
}
