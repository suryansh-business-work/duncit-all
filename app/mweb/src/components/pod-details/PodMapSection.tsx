import { useState, type ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PlaceIcon from '@mui/icons-material/Place';
import VideocamIcon from '@mui/icons-material/Videocam';
import { DuncitButton } from '@duncit/buttons';
import { hostVenueAddress } from '@duncit/utils';
import { Link as RouterLink } from 'react-router';
import PodLocationMap from '../../pages/pod-details-page/PodLocationMap';
import VenueMapPreview from '../VenueMapPreview';
import { AIRY, DateBlock, TicketEdge } from '../ui-standard';
import ExternalVenueNotice from './ExternalVenueNotice';
import JoinMeetingButton from './JoinMeetingButton';
import PodMetaRow from './PodMetaRow';
import { SURFACE_SX } from '../../theme';
import { venueUrl } from '../../utils/seoUrls';
import { formatMeetingPlatform } from '../../utils/meetingPlatform';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';

interface Props {
  pod: any;
  location?: any;
  venue?: any;
  /** Fetches the meeting link through `joinPodMeeting` — the call itself is
   * the attendance mark, so the button must never link to the pod field. */
  onJoinMeeting: () => Promise<string>;
  /** The ticket's last row: who is going. */
  children?: ReactNode;
}

const venueParts = (venue: any) => [
  venue.venue_name,
  venue.address_line1,
  venue.address_line2,
  venue.locality,
  venue.city,
  venue.state,
  venue.postal_code,
  venue.country,
];

/** A row's main line, and the quiet one under it. */
const mainSx = { fontSize: 16, fontWeight: 600, lineHeight: '24px', overflowWrap: 'anywhere' } as const;
const quietSx = { fontSize: 13, lineHeight: '20px', color: 'text.secondary' } as const;
const linkSx = { px: 0, minWidth: 0, minHeight: 32, color: 'accent.main', '&:hover': { bgcolor: 'transparent' } } as const;

/** The pod's ticket: the date, the day and the times over the tear line, then
 * where it is (or how to join, for a virtual pod) with its map one tap away,
 * and who is going. Native twin: details/PodSchedule. */
export default function PodMapSection({ pod, location, venue, onJoinMeeting, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatPattern, formatDate, formatTime } = useDateFormat();
  const [mapOpen, setMapOpen] = useState(false);
  const isVirtual = pod.pod_mode === 'VIRTUAL';
  // The host's own venue, not onboarded on Duncit: what they entered, and a warning.
  const hostVenue = isVirtual ? null : pod.host_venue;
  const locationName = hostVenue?.name ?? venue?.venue_name ?? location?.location_name ?? null;
  const zone = (location?.location_zones ?? []).find(
    (item: any) => item.zone_name === pod.zone_name
  );
  const pincode = zone?.pincode || location?.location_pincode || null;
  const venueAddress = venue ? venueParts(venue).slice(1).filter(Boolean).join(', ') : '';
  const address = hostVenue ? hostVenueAddress(hostVenue) : venueAddress;
  const start = pod.pod_date_time;
  const ends = pod.pod_end_date_time ? formatTime(pod.pod_end_date_time) : '';

  return (
    <Box
      data-testid="pod-schedule"
      sx={{ ...SURFACE_SX, border: 0, borderRadius: AIRY.radius, pb: 2, overflow: 'hidden' }}
    >
      <Stack data-testid="pod-schedule-time" direction="row" spacing={2} sx={{ alignItems: 'center', p: 2, pb: 1 }}>
        <DateBlock day={formatPattern(start, 'dd')} month={formatPattern(start, 'MMM')} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={mainSx}>
            {start ? `${formatPattern(start, 'EEEE')}, ${formatTime(start)}` : t('mweb.podDetails.datePending')}
          </Typography>
          {start && (
            <Typography data-testid="pod-schedule-date" sx={quietSx}>
              {[formatDate(start), ends ? t('mweb.home.endsAt', { vars: { time: ends } }) : '']
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          )}
        </Box>
      </Stack>
      <TicketEdge />
      <Stack spacing={2} sx={{ px: 2, pt: 1 }}>
        {isVirtual ? (
          <PodMetaRow testId="pod-schedule-platform" icon={<VideocamIcon />}>
            <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
              <Typography sx={mainSx}>{formatMeetingPlatform(pod.meeting_platform, t)}</Typography>
              {pod.meeting_url ? (
                <JoinMeetingButton onJoin={onJoinMeeting} />
              ) : (
                <Typography sx={quietSx}>{t('mweb.podDetails.meetingLinkAfterJoin')}</Typography>
              )}
              {pod.meeting_notes && (
                <Typography sx={{ ...quietSx, whiteSpace: 'pre-wrap' }}>{pod.meeting_notes}</Typography>
              )}
            </Stack>
          </PodMetaRow>
        ) : (
          <>
          {hostVenue && <ExternalVenueNotice venue={hostVenue} />}
            <PodMetaRow testId="pod-schedule-place" icon={<PlaceIcon />}>
              <Typography sx={mainSx}>{locationName ?? '—'}</Typography>
              {address && <Typography sx={quietSx}>{address}</Typography>}
              <Stack direction="row" spacing={3}>
                {hostVenue && (
                  <DuncitButton data-testid="pod-host-venue-maps" href={hostVenue.maps_url} target="_blank" rel="noreferrer" size="small" endIcon={<ChevronRightIcon />} sx={linkSx}>
                    {t('mweb.podDetails.openInMaps')}
                  </DuncitButton>
                )}
                {locationName && !hostVenue && (
                  <DuncitButton
                    data-testid="pod-map-toggle"
                    size="small"
                    aria-expanded={mapOpen}
                    endIcon={mapOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    onClick={() => setMapOpen((open) => !open)}
                    sx={linkSx}
                  >
                    {t('mweb.podDetails.map')}
                  </DuncitButton>
                )}
                {venue && (
                  <DuncitButton
                    data-testid="pod-venue-details"
                    component={RouterLink}
                    to={venueUrl(venue.id)}
                    size="small"
                    endIcon={<ChevronRightIcon />}
                    sx={linkSx}
                  >
                    {t('mweb.podDetails.venueDetails')}
                  </DuncitButton>
                )}
              </Stack>
            </PodMetaRow>
          </>
        )}
        {mapOpen &&
          (venue ? (
            <VenueMapPreview title={venue.venue_name} parts={venueParts(venue)} lat={venue.lat} lng={venue.lng} />
          ) : (
            <PodLocationMap locationName={locationName} zoneName={pod.zone_name} pincode={pincode} />
          ))}
        {children}
      </Stack>
    </Box>
  );
}
