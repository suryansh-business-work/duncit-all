import { Link as RouterLink } from 'react-router';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { coverImageUrl, ownVenueRowCopy } from '@duncit/utils';
import {
  HostPodActionsMenu,
  VENUE_REJECTED_NOTE,
  isVenueRejected,
  venueApprovalChip,
} from '@duncit/host-pod-actions';
import PodThumb from './PodThumb';
import VenueCounteredChip from './VenueCounteredChip';
import type { HostPodRowActions } from './hostPodRowActions';
import { formatDateTime } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';

function formatDate(value?: string | null) {
  return formatDateTime(value) || '—';
}

interface Props extends HostPodRowActions {
  pod: any;
}

/** One hosted pod row inside the Your-pods card — cover, title, when/where, the
 * Paid/Free pill and the host's actions behind a single overflow menu. A
 * venue-rejected pod shows its status + the resubmission note. */
export default function HostPodRow({
  pod,
  actions,
  onClubAdmin,
  onSeeAttendance,
  onChallenges,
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
  return (
    <Stack data-testid={`host-pod-row-${pod.id}`} spacing={1} sx={{ px: 2, py: 1.5 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Box
          component={RouterLink}
          to={podPath}
          data-testid={`host-pod-open-${pod.id}`}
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
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
              {pod.pod_title}
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: 'text.secondary', display: 'block' }}
            >
              {formatDate(pod.pod_date_time)}
              {pod.zone_name ? ` · ${pod.zone_name}` : ''}
            </Typography>
            <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
              <Chip
                data-testid={`host-pod-type-${pod.id}`}
                label={free ? t('mweb.podType.free') : t('mweb.podType.paid')}
                sx={{ height: 24, bgcolor: 'action.hover', color: free ? 'success.main' : 'secondary.main', fontWeight: 600 }}
              />
              {approvalChip && (
                <Chip
                  data-testid={`host-pod-approval-${pod.id}`}
                  label={own?.status ?? approvalChip.label}
                  color={approvalChip.color}
                  sx={{ height: 24 }}
                />
              )}
              <VenueCounteredChip podId={pod.id} status={pod.venue_offer_status} />
            </Stack>
          </Box>
        </Box>
        <HostPodActionsMenu
          {...actions}
          sheet={{ moreLabel: t('mweb.createPod.moreOptions') }}
          podId={pod.id}
          onClubAdmin={onClubAdmin}
          onSeeAttendance={onSeeAttendance}
          onChallenges={onChallenges}
          onSlotRequest={onSlotRequest}
          onRequestChange={onRequestChange}
          requestChangeLabel={requestChangeLabel}
          onChatWithVenue={onChatWithVenue}
          chatWithVenueLabel={chatWithVenueLabel}
        />
      </Stack>
      {rejected && (
        <Alert
          data-testid={`host-pod-rejected-note-${pod.id}`}
          severity="warning"
          icon={<InfoOutlinedIcon fontSize="small" />}
          sx={{ py: 0.25 }}
        >
          {own?.note ?? VENUE_REJECTED_NOTE}
        </Alert>
      )}
    </Stack>
  );
}
