import { useCallback, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Grid, Stack, Typography } from '@mui/material';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import { PlanPrices } from '@duncit/venue-smart/plans';
import VenueKitInterestsTable, { INTEREST_STATUSES } from './VenueKitInterestsTable';
import { VENUE_KIT_SUMMARY } from './queries';

/** Plan prices are national, so the server lets only a Super Admin change them. */
const PRICE_EDITOR = 'SUPER_ADMIN';

/**
 * Venues console → Plans: the four yearly plans with their prices, and every
 * venue that asked for the Venue Kit before it became part of Smart, with where
 * the team has taken each one. One venue's plan is on the venue's own page.
 */
export default function VenuePlansPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const refetchTable = useRef<(() => void) | null>(null);
  const summary = useQuery(VENUE_KIT_SUMMARY, { fetchPolicy: 'cache-and-network' });
  const { refetch } = summary;
  const counts = summary.data?.venueKitInterestSummary;

  const refreshList = useCallback(() => {
    refetchTable.current?.();
    refetch().catch((err: unknown) => {
      logs.portal.venues.error('venueKit', 'summary', { msg: 'Venue Kit summary refetch failed', reason: parseApiError(err) });
    });
  }, [refetch]);

  const countOf = (status: string) => counts?.by_status.find((row) => row.status === status)?.count ?? 0;

  return (
    <Stack spacing={3}>
      <div>
        <Typography variant="h4" component="h1">
          {t('venuePlans.console.pageTitle')}
        </Typography>
        <Typography color="text.secondary">{t('venuePlans.console.pageSubtitle')}</Typography>
      </div>

      <PlanPrices canEdit={(user?.roles ?? []).includes(PRICE_EDITOR)} logger={logs.portal.venues} />

      <Stack spacing={1.5}>
        <div>
          <Typography variant="h6" component="h2">
            {t('venuePlans.console.kitHeading')}
          </Typography>
          <Typography color="text.secondary">{t('venuePlans.console.kitIntro')}</Typography>
        </div>
        <Grid container spacing={1} component="ul" aria-live="polite" sx={{ listStyle: 'none', p: 0, m: 0 }}>
          <Grid component="li">
            <Chip color="primary" label={`${t('venueKit.console.total')}: ${counts?.total ?? 0}`} />
          </Grid>
          <Grid component="li">
            <Chip color="success" variant="outlined" label={`${t('venueKit.console.phoneVerified')}: ${counts?.phone_verified ?? 0}`} />
          </Grid>
          {INTEREST_STATUSES.map((status) => (
            <Grid key={status} component="li">
              <Chip variant="outlined" label={`${t(`venueKit.console.statuses.${status}`)}: ${countOf(status)}`} />
            </Grid>
          ))}
        </Grid>
        <VenueKitInterestsTable refetchRef={refetchTable} onChanged={refreshList} />
      </Stack>
    </Stack>
  );
}
