import type { Control, FieldValues } from 'react-hook-form';
import { Alert, Grid, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import OfferPayoutView from '../payout/OfferPayoutView';
import type { PodTermsValues } from '../pod-terms/pod-terms';
import PodTermsFields from '../pod-terms/PodTermsFields';
import type { useHostAcceptCheck } from './useHostAcceptCheck';

interface Props<T extends FieldValues & PodTermsValues> {
  control: Control<T>;
  /** The pod's spots: the minimum runs to the spots less the host's own seat. */
  spots: number;
  /** The server's live answer for the terms as typed (`useHostAcceptCheck`). */
  check: ReturnType<typeof useHostAcceptCheck>;
  /** The minimum paid guests the payout is worked out at, to say the pod goes ahead there. */
  minPaidGuests: number | null;
}

/**
 * Under the host's Accept: the pod's ticket and minimum paid guests (they may
 * change either as they accept), the host's own payout on them, and — when the
 * server would refuse the accept — why, in its words, before they press.
 */
export default function HostAcceptTerms<T extends FieldValues & PodTermsValues>({ control, spots, check, minPaidGuests }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} sx={{ mt: 2 }} data-testid="host-accept-terms">
      <Grid container spacing={1.5}>
        <PodTermsFields control={control} spots={spots} />
      </Grid>
      {check.error && <Alert severity="error">{t('availability.offers.quoteFailed')}</Alert>}
      {check.result && !check.result.ok && (
        <Alert severity="warning" data-testid="host-accept-refused">
          {check.result.message ?? t('availability.offers.quoteFailed')}
        </Alert>
      )}
      <OfferPayoutView payout={check.result?.payout} loading={check.loading} minPaidGuests={minPaidGuests} />
    </Stack>
  );
}
