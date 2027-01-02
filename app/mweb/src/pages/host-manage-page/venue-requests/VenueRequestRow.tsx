import { Link as RouterLink } from 'react-router';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { coverImageUrl, hasVenueChat, ownVenueRowCopy } from '@duncit/utils';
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
  // A pod at the host's own venue waits on Duncit, not on a venue.
  const own = ownVenueRowCopy(pod, t);
  const approvalChip = venueApprovalChip(pod.venue_approval_status);
  const rejected = isVenueRejected(pod.venue_approval_status);
  const free = pod.pod_type === 'FREE';
  const podPath = pod.club_slug && pod.pod_id ? `/club/${pod.club_slug}/pod/${pod.pod_id}` : '#';
  const venueName = own?.venueName ?? (pod.place_label || pod.zone_name || '—');
  const declineReason = pod.venue_decline_reason
    ? t('studioMenu.pods.declineReason', { vars: { reason: pod.venue_decline_reason } })
    : null;
  const reason = own ? own.reason : declineReason;

  return (
    <Stack data-testid={`venue-request-row-${pod.id}`} spacing={1.5} sx={{ px: 2, py: 2 }}>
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
          <Stack spacing={0.5} sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>{pod.pod_title}</Typography>
            <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>
              {venueName}
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              {t('mweb.hostManage.eventDate')}: {formatDateTime(pod.pod_date_time) || '—'}
            </Typography>
            <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, pt: 0.5 }}>
              <Chip
                data-testid={`venue-request-type-${pod.id}`}
                label={free ? t('mweb.podType.free') : t('mweb.podType.paid')}
                sx={{ height: 24, bgcolor: 'action.hover', color: free ? 'success.main' : 'secondary.main', fontWeight: 600 }}
              />
              {approvalChip && (
                <Chip
                  data-testid={`venue-request-approval-${pod.id}`}
                  label={own?.status ?? approvalChip.label}
                  color={approvalChip.color}
                  sx={{ height: 24 }}
                />
              )}
              <VenueCounteredChip podId={pod.id} status={pod.venue_offer_status} />
            </Stack>
          </Stack>
        </Box>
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

      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
        {t('mweb.hostManage.requestedOn')}: {formatDateTime(pod.created_at) || '—'}
      </Typography>

      {rejected && (
        <Alert
          data-testid={`venue-request-note-${pod.id}`}
          severity="warning"
          icon={<InfoOutlinedIcon fontSize="small" />}
          sx={{ py: 0.25 }}
        >
          {/* The reason first, when one was given, then what to do next. */}
          {reason ? (
            <Box component="span" sx={{ display: 'block', fontWeight: 600 }} data-testid={`venue-request-reason-${pod.id}`}>
              {reason}
            </Box>
          ) : null}
          {own?.note ?? VENUE_REJECTED_NOTE}
        </Alert>
      )}
      {hasVenueChat(pod) && <VenueRequestReach podId={pod.id} />}
    </Stack>
  );
}
