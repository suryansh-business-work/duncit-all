import { useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { VenueSetupTarget } from '@duncit/utils';
import { MY_VENUES_SETUP } from './queries';
import VenueSetupProgress from './VenueSetupProgress';

interface Props {
  venueId: string;
  /** Opens the Venue Options page that fills the part the owner picked. */
  onOpen: (target: VenueSetupTarget) => void;
}

/**
 * The owner's own checklist on the venue dashboard (Partners console and mWeb):
 * shown until the venue is fully set up. A failed or missing answer shows
 * nothing — the dashboard under it does not depend on it.
 */
export default function VenueSetupCard({ venueId, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = useQuery(MY_VENUES_SETUP, { fetchPolicy: 'cache-and-network' });
  const progress = data?.myVenues.find((venue) => venue.id === venueId)?.setup_progress;
  if (!progress || progress.percent >= 100) return null;
  return (
    <Card variant="outlined" data-testid="venue-setup-card">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSettings.progress.title')}
          </Typography>
          <VenueSetupProgress progress={progress} onOpen={onOpen} />
        </Stack>
      </CardContent>
    </Card>
  );
}
