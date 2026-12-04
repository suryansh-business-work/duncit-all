import type { ReactNode } from 'react';
import { Alert, Box } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { SetupConfig, SetupVenue, VenueSetupInput } from './queries';
import { useVenueSetup } from './useVenueSetup';

export interface LoadedSetup {
  venue: SetupVenue;
  config: SetupConfig;
  save: (input: VenueSetupInput) => Promise<void>;
}

interface Props {
  venueId: string;
  testId: string;
  children: (setup: LoadedSetup) => ReactNode;
}

/**
 * The picked venue's setup and the catalogue, loaded before a setup card
 * draws — loading, and "could not load" with Try again (the native app's
 * VenueSetupBody, the Partner app's VenueSetupEditor states).
 */
export default function VenueSetupBody({ venueId, testId, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { venue, config, loading, error, refetch, save } = useVenueSetup(venueId);

  if (loading) {
    return (
      <Box data-testid={`${testId}-loading`}>
        <Loader size={24} sx={{ py: 4 }} />
      </Box>
    );
  }
  if (error || !venue || !config) {
    return (
      <Alert
        severity="error"
        data-testid={`${testId}-load-error`}
        action={
          <DuncitButton
            color="inherit"
            size="small"
            onClick={() => fireAndForget(refetch(), logs.mWeb, 'venueSetup', 'retry')}
            data-testid={`${testId}-retry`}
          >
            {t('shell.common.retry')}
          </DuncitButton>
        }
      >
        {error ? parseApiError(error, t('partners.venueSetup.loadFailed')) : t('partners.venueSetup.loadFailed')}
      </Alert>
    );
  }
  return <>{children({ venue, config, save })}</>;
}
