import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PlaceIcon from '@mui/icons-material/Place';
import ScheduleSendIcon from '@mui/icons-material/ScheduleSend';
import { coverImageUrl, hasVenueChat } from '@duncit/utils';
import {
  HostPodActionsMenu,
  VENUE_REJECTED_NOTE,
  isVenueRejected,
  venueApprovalChip,
} from '@duncit/host-pod-actions';
import PodThumb from '../PodThumb';
import type { HostPodRowActions } from '../hostPodRowActions';
import VenueCounteredChip from '../VenueCounteredChip';
import VenueRequestReach from './VenueRequestReach';
import { formatDateTime } from '../../../utils/dateFormat';
import { useTranslation } from '../../../i18n/useTranslation';

/** One labelled fact on the row — the venue, and the two dates. */
function RequestFact({
  icon,
  label,
  value,
}: Readonly<{ icon: ReactNode; label: string; value: string }>) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Box sx={{ color: 'text.secondary', display: 'flex' }}>{icon}</Box>
      <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
        {label}: <Box component="strong" sx={{ color: 'text.primary', fontWeight: 600 }}>{value}</Box>
      </Typography>
    </Stack>
  );
}

interface Props extends HostPodRowActions {
  pod: any;
}

/**
 * A pod whose venue has not answered yet — or has refused. It carries the
 * request's own facts (which venue, when it was asked for, which event date)
 * that Your Pods has no room for, and keeps the same overflow menu so the host
 * can still edit, resubmit or cancel from here.
 */
export default function VenueRequestRow({
  pod,
  actions,
  onClubAdmin,
  onSeeAttendance,
  onSlotRequest,
  onRequestChange,
  requestChangeLabel,
  onChatWithVenue,
  chatWithVenueLabel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const approvalChip = venueApprovalChip(pod.venue_approval_status);
  const rejected = isVenueRejected(pod.venue_approval_status);
  const free = pod.pod_type === 'FREE';
  const podPath = pod.club_slug && pod.pod_id ? `/club/${pod.club_slug}/pod/${pod.pod_id}` : '#';
  const venueName = pod.place_label || pod.zone_name || '—';

  return (
    <Stack data-testid={`venue-request-row-${pod.id}`} spacing={1} sx={{ px: 2, py: 1.75 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Box
          component={RouterLink}
          to={podPath}
          data-testid={`venue-request-open-${pod.id}`}
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 1.5,
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <PodThumb src={coverImageUrl(pod.pod_images_and_videos)} />
          <Stack spacing={0.25} sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
              {pod.pod_title}
            </Typography>
            <RequestFact
              icon={<PlaceIcon sx={{ fontSize: 14 }} />}
              label={t('mweb.common.venue')}
              value={venueName}
            />
            <RequestFact
              icon={<ScheduleSendIcon sx={{ fontSize: 14 }} />}
              label={t('mweb.hostManage.requestedOn')}
              value={formatDateTime(pod.created_at) || '—'}
            />
            <RequestFact
              icon={<EventAvailableIcon sx={{ fontSize: 14 }} />}
              label={t('mweb.hostManage.eventDate')}
              value={formatDateTime(pod.pod_date_time) || '—'}
            />
            {approvalChip && (
              <Box sx={{ pt: 0.5 }}>
                <Chip
                  data-testid={`venue-request-approval-${pod.id}`}
                  label={approvalChip.label}
                  color={approvalChip.color}
                  sx={{ height: 24 }}
                />
              </Box>
            )}
            <VenueCounteredChip podId={pod.id} status={pod.venue_offer_status} />
          </Stack>
        </Box>
        <Chip
          data-testid={`venue-request-type-${pod.id}`}
          label={free ? t('mweb.podType.free') : t('mweb.podType.paid')}
          color={free ? 'success' : 'primary'}
          variant="outlined"
          sx={{ height: 24 }}
        />
        <HostPodActionsMenu
          {...actions}
          sheet={{ moreLabel: t('mweb.createPod.moreOptions') }}
          podId={pod.id}
          onClubAdmin={onClubAdmin}
          onSeeAttendance={onSeeAttendance}
          onSlotRequest={onSlotRequest}
          onRequestChange={onRequestChange}
          requestChangeLabel={requestChangeLabel}
          onChatWithVenue={onChatWithVenue}
          chatWithVenueLabel={chatWithVenueLabel}
        />
      </Stack>

      {rejected && (
        <Alert
          data-testid={`venue-request-note-${pod.id}`}
          severity="warning"
          icon={<InfoOutlinedIcon fontSize="small" />}
          sx={{ py: 0.25 }}
        >
          {/* The venue's own words first, when it gave any, then what to do next. */}
          {pod.venue_decline_reason ? (
            <Box component="span" sx={{ display: 'block', fontWeight: 600 }} data-testid={`venue-request-reason-${pod.id}`}>
              {t('studioMenu.pods.declineReason', { vars: { reason: pod.venue_decline_reason } })}
            </Box>
          ) : null}
          {VENUE_REJECTED_NOTE}
        </Alert>
      )}
      {hasVenueChat(pod) && <VenueRequestReach podId={pod.id} />}
    </Stack>
  );
}
