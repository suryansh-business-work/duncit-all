import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import VenuePageFrame from '../venue-manage-page/VenuePageFrame';
import PinnedActionPage from '../../components/PinnedActionPage';
import { useTranslation } from '../../i18n/useTranslation';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';
import { MY_VENUES_SETUP, type SetupListVenue } from './queries';

interface Props {
  icon: ReactNode;
  /** The option's catalogue title and hint (`mweb.studioOptions.*`), already translated. */
  title: string;
  hint: string;
  testId: string;
  /** The page body for the picked venue; `refetch` re-reads the venues (their settings). */
  children: (venue: SetupListVenue, refetch: () => Promise<unknown>) => ReactNode;
}

/**
 * A Venue Options setup page on mWeb — the native app's VenueSetupFrame and
 * the Partner app's VenueSetupPage: the title, the venue switcher, the hint and
 * the body for the picked venue at ANY status, so a draft or a venue under
 * review can be set up before it is approved. The body is keyed on the venue,
 * so switching starts fresh.
 */
export default function VenueSetupFrame({ icon, title, hint, testId, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(MY_VENUES_SETUP, { fetchPolicy: 'cache-and-network' });
  const venues = data?.myVenues ?? [];
  const { venue, selectVenue } = useSelectedVenue(venues);

  return (
    <PinnedActionPage>
      <VenuePageFrame
        icon={icon}
        title={title}
        venues={venues}
        venue={venue}
        onSelect={selectVenue}
        loading={loading && !data}
        refreshing={loading && !!data}
        error={error}
        noVenuesMessage={t('mweb.venueSettingsPage.noVenues')}
      >
        {venue && (
          <Stack spacing={3} key={venue.id} sx={RISE_CHILDREN_SX} data-testid={testId}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {hint}
            </Typography>
            {children(venue, refetch)}
          </Stack>
        )}
      </VenuePageFrame>
    </PinnedActionPage>
  );
}
