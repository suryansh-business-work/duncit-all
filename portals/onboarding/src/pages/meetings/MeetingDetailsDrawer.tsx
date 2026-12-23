import { Box, Divider, Drawer, Link, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { InfoRow, StatusChip, type StatusColorMap } from '@duncit/ui';
import { onboardingKindLabel } from '../../utils/onboardingKinds';
import { meetingStatusLabel } from './statusLabel';
import MeetingSourceChip from './MeetingSourceChip';
import MeetingSurveyAnswers from './MeetingSurveyAnswers';
import type { OnboardingMeeting } from './queries';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { OnboardingMeetingNotetaker } from '@duncit/notetaker';

const STATUS_COLOR: StatusColorMap = {
  REQUESTED: 'default',
  SCHEDULED: 'info',
  DONE: 'success',
  CANCELLED: 'error',
};
const fmt = (iso?: string | null) => (iso ? formatDateTime(iso) : '—');

interface Props {
  meeting: OnboardingMeeting | null;
  onClose: () => void;
  onEdit?: (meeting: OnboardingMeeting) => void;
  onCancel?: (meeting: OnboardingMeeting) => void;
}

// Right-side details drawer for a single onboarding meeting (incl. survey answers).
export default function MeetingDetailsDrawer({ meeting, onClose, onEdit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const blocked = !!meeting && (meeting.status === 'CANCELLED' || meeting.approval_status === 'DENIED');
  // The drawer is a details view, so it only offers the ONE action the request is
  // still waiting on. A meeting is waiting to be scheduled while it is REQUESTED;
  // once it holds a slot (SCHEDULED) or has already happened (DONE) there is
  // nothing to schedule here — rescheduling stays on the row's Actions menu.
  const showEdit = !!onEdit && meeting?.status === 'REQUESTED' && !blocked;
  const showCancel =
    !!onCancel && !blocked && (meeting?.status === 'REQUESTED' || meeting?.status === 'SCHEDULED');
  const catPath = meeting
    ? [meeting.super_category_name, meeting.category_name, meeting.sub_category_name].filter(Boolean).join(' › ')
    : '';
  return (
    <Drawer anchor="right" open={!!meeting} onClose={onClose} slotProps={{
      // A temporary Drawer's paper is already role="dialog"; this names it.
      paper: { 'aria-labelledby': 'meeting-details-title', sx: { width: { xs: '100%', sm: 380 } } }
    }}>
      {meeting && (
        <Stack spacing={2} sx={{ p: 2 }} data-testid="meeting-details">
          <Stack
            direction="row"
            sx={{
              justifyContent: "space-between",
              alignItems: "flex-start"
            }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="overline"
                sx={{
                  color: "text.secondary",
                  fontWeight: 800
                }}>
                {t('onboarding.meetings.kindMeeting', { vars: { kind: onboardingKindLabel(meeting.kind, t) } })}
              </Typography>
              <Typography variant="h6" component="h2" id="meeting-details-title" data-testid="meeting-details-title" sx={{
                fontWeight: 900
              }}>
                {meeting.user_name || meeting.contact_name || 'Applicant'}
              </Typography>
            </Box>
            <DuncitIconButton size="small" onClick={onClose} aria-label={t('shell.common.close')}><CloseIcon /></DuncitIconButton>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <StatusChip status={meeting.status} colorMap={STATUS_COLOR} label={meetingStatusLabel(meeting)} sx={{ alignSelf: 'flex-start', fontWeight: 800 }} />
            <MeetingSourceChip meeting={meeting} />
          </Stack>

          {catPath && <InfoRow label={t('onboarding.common.category')} value={catPath} />}
          <InfoRow label={t('onboarding.meetings.requestedFor')} value={fmt(meeting.requested_at)} />
          <InfoRow label={t('onboarding.meetings.scheduled')} value={fmt(meeting.scheduled_at)} />
          <InfoRow label={t('onboarding.common.contact')} value={[meeting.user_email, meeting.contact_phone].filter(Boolean).join(' · ') || '—'} />

          {meeting.meeting_link && !blocked && (
            <Box>
              <Typography
                variant="caption"
                sx={{
                  color: "text.secondary",
                  fontWeight: 700
                }}>{t('onboarding.meetings.meetingLink')}</Typography>
              <Box>
                <Link href={meeting.meeting_link} target="_blank" rel="noopener" variant="body2" data-testid="meeting-details-join">{t('onboarding.meetings.joinMeeting')}</Link>
              </Box>
            </Box>
          )}
          {meeting.notes && <InfoRow label={t('onboarding.meetings.notes')} value={meeting.notes} />}
          {meeting.status === 'CANCELLED' && meeting.cancel_reason && <InfoRow label={t('onboarding.meetings.cancelReason')} value={meeting.cancel_reason} />}

          <Divider />
          <MeetingSurveyAnswers meeting={meeting} />

          {!blocked && (
            <>
              <Divider />
              <OnboardingMeetingNotetaker meetingId={meeting.id} meetingLink={meeting.meeting_link} label={meeting.user_name || meeting.contact_name || meeting.request_no || ''} />
            </>
          )}

          {(showEdit || showCancel) && (
            <>
              <Divider />
              <Stack direction="row" spacing={1}>
                {showEdit && <DuncitButton variant="contained" onClick={() => onEdit?.(meeting)} data-testid="meeting-details-schedule">{t('onboarding.meetings.schedule')}</DuncitButton>}
                {showCancel && <DuncitButton color="error" onClick={() => onCancel?.(meeting)} data-testid="meeting-details-cancel">{t('shell.common.cancel')}</DuncitButton>}
              </Stack>
            </>
          )}
        </Stack>
      )}
    </Drawer>
  );
}
