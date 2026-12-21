import { useQuery } from '@apollo/client/react';
import { Alert, Grid } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { VENUE_EVENT_FIGURES } from './queries';

/** Events conducted, upcoming and live now at the picked venue (null = every venue the partner owns). */
export default function VenueEventCards({ venueId }: Readonly<{ venueId: string | null }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery(VENUE_EVENT_FIGURES, {
    variables: { venue_id: venueId },
    fetchPolicy: 'cache-and-network',
  });
  // Never a "0" the server did not say.
  if (error && !data) return <Alert severity="error">{error.message}</Alert>;
  const figures = data?.venuePodsSummary;
  const cards = [
    { key: 'conducted', label: t('mweb.studioPods.eventsConducted'), hint: t('mweb.studioPods.eventsConductedHint'), value: figures?.events_conducted },
    { key: 'upcoming', label: t('mweb.studioPods.bucketUpcoming'), hint: t('mweb.studioPods.eventsUpcomingHint'), value: figures?.upcoming },
    { key: 'live', label: t('mweb.studioPods.bucketLive'), hint: t('mweb.studioPods.eventsLiveHint'), value: figures?.ongoing },
  ];
  return (
    <Grid container spacing={2}>
      {cards.map((card) => (
        <Grid key={card.key} size={{ xs: 12, sm: 4 }}>
          <StatCard
            testId={`venue-events-${card.key}`}
            label={card.label}
            labelWeight={800}
            labelSx={{ lineHeight: 1.4 }}
            value={card.value}
            valueWeight={950}
            hint={card.hint}
            loading={!figures}
            skeletonProps={{ width: 90, height: 36 }}
            headerSx={{ mb: 0.75 }}
            sx={{ height: '100%', borderRadius: 2 }}
          />
        </Grid>
      ))}
    </Grid>
  );
}
