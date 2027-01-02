import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import ConfirmationNumberIcon from '@mui/icons-material/ConfirmationNumber';
import DirectionsIcon from '@mui/icons-material/Directions';
import { ambientDateFormatter } from '@duncit/app-settings';
import { radii, spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { coverImageUrl, daysUntil, mapDirectionsUrl } from '@duncit/utils';
import { DateBlock } from '../../components/ui-standard';
import { SURFACE_SX } from '../../theme';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import PodHistoryCover from './PodHistoryCover';
import StatusPill from './StatusPill';
import { POD_HISTORY_BOOKING_TICKET, type BookingTicket, type PodHistoryItem } from './queries';

const BUTTON_SX = {
  minHeight: 48,
  borderRadius: `${radii.pill}px`,
  fontWeight: 700,
} as const;

/** The soonest pod the member is going to: its photo, when and where, the
 * ticket and the way there. Native twin: PodHistoryNextCard. */
export default function PodHistoryNextCard({ item }: Readonly<{ item: PodHistoryItem }>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const pod = item.pod;
  const when = pod?.pod_date_time ?? '';
  const formatter = ambientDateFormatter();
  const { data } = useQuery<{ myEventTicketForPod: BookingTicket | null }>(POD_HISTORY_BOOKING_TICKET, {
    variables: { podId: pod?.id ?? '' },
    skip: !pod?.id,
  });
  const ticket = data?.myEventTicketForPod;
  const place = ticket?.venue_name || pod?.locality || pod?.zone_name || '';
  const destination = [ticket?.venue_name, ticket?.venue_address].filter(Boolean).join(', ');
  const days = when ? daysUntil(when) : 0;
  const soon = days === 1 ? t('mweb.podHistory.tomorrow') : t('mweb.podHistory.inDays', { vars: { count: days } });
  const detailPath = `/pod-history/${item.id}`;

  return (
    <Box data-testid="pod-history-next" sx={{ ...SURFACE_SX, borderRadius: `${radii.xs}px`, overflow: 'hidden' }}>
      <Box
        component={RouterLink}
        to={detailPath}
        data-testid={`pod-history-card-${item.id}`}
        sx={{ display: 'block', color: 'inherit', textDecoration: 'none' }}
      >
        <PodHistoryCover src={coverImageUrl(pod?.pod_images_and_videos)}>
          <StatusPill onPhoto label={days <= 0 ? t('mweb.podHistory.today') : soon} />
        </PodHistoryCover>
        <Stack
          direction="row"
          sx={{
            gap: `${spacing.md}px`,
            alignItems: 'center',
            p: `${spacing.card}px`,
            pb: 0,
          }}
        >
          {when && <DateBlock day={formatter.formatPattern(when, 'dd')} month={formatter.formatPattern(when, 'MMM')} />}
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography sx={{ fontSize: 17, fontWeight: 700 }}>{pod?.pod_title ?? t('mweb.podHistory.pod')}</Typography>
            <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
              {[when && `${formatter.formatPattern(when, 'EEE')}, ${formatTime(when)}`, place]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </Box>
        </Stack>
      </Box>
      <Box
        sx={{
          borderTop: '1px dashed',
          borderColor: 'divider',
          m: `${spacing.lg}px`,
        }}
      />
      <Stack
        direction="row"
        sx={{
          gap: `${spacing.md}px`,
          px: `${spacing.card}px`,
          pb: `${spacing.card}px`,
        }}
      >
        <DuncitButton
          component={RouterLink}
          to={detailPath}
          variant="contained"
          startIcon={<ConfirmationNumberIcon />}
          data-testid="pod-history-view-ticket"
          sx={{ ...BUTTON_SX, flex: 1 }}
        >
          {t('mweb.podHistory.viewTicket')}
        </DuncitButton>
        {destination && (
          <DuncitButton
            href={mapDirectionsUrl(destination)}
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<DirectionsIcon />}
            data-testid="pod-history-directions"
            sx={{
              ...BUTTON_SX,
              px: `${spacing.lg}px`,
              bgcolor: 'action.selected',
              color: 'text.primary',
            }}
          >
            {t('mweb.liveRoles.directions')}
          </DuncitButton>
        )}
      </Stack>
    </Box>
  );
}
