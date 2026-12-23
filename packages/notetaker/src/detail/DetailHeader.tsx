import { Alert, Grid, Link, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { InfoRow, StatusChip } from '@duncit/ui';
import { CRM_DASH } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { durationText, NOTES_STATUS_COLORS, STATUS_COLORS } from '../meeting';
import type { NotetakerMeetingDetail } from '../operations';

const at = (iso: string | null | undefined) => (iso ? formatDateTime(iso) : CRM_DASH);

/** Who, when and how far: the status, the bot, admission, consent, review and why anything failed. */
export default function DetailHeader({ meeting }: Readonly<{ meeting: NotetakerMeetingDetail }>) {
  const { t } = useTranslation();
  const rows: Array<[string, string]> = [
    [t('notetaker.detail.bot'), meeting.bot_name],
    [t('notetaker.detail.admission'), meeting.admitted_at ? t('notetaker.detail.admittedAt', { vars: { time: at(meeting.admitted_at) } }) : t('notetaker.detail.notAdmitted')],
    [t('notetaker.detail.scheduledAt'), at(meeting.scheduled_at)],
    [t('notetaker.detail.startedAt'), at(meeting.started_at)],
    [t('notetaker.detail.endedAt'), at(meeting.ended_at)],
    [t('notetaker.detail.duration'), durationText(meeting.duration_seconds) ?? CRM_DASH],
    [t('notetaker.detail.participants'), meeting.participants == null ? CRM_DASH : String(meeting.participants)],
    [t('notetaker.detail.owner'), meeting.owner_name || CRM_DASH],
    [t('notetaker.detail.link'), meeting.link?.label || CRM_DASH],
    [t('notetaker.detail.language'), t(`notetaker.language.${meeting.language || 'default'}`)],
    [
      t('notetaker.detail.consent'),
      meeting.consent_confirmed_by
        ? t('notetaker.detail.consentBy', { vars: { name: meeting.consent_confirmed_by, time: at(meeting.consent_confirmed_at) } })
        : t('notetaker.detail.noConsent'),
    ],
  ];
  if (meeting.segments_total > 0) {
    rows.push([t('notetaker.tab.transcript'), t('notetaker.detail.progress', { vars: { done: meeting.segments_done, total: meeting.segments_total } })]);
  }
  return (
    <Stack spacing={2} data-testid="notetaker-detail-header">
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        <StatusChip status={meeting.status} colorMap={STATUS_COLORS} label={t(`notetaker.status.${meeting.status}`)} />
        <StatusChip status={meeting.notes_status} colorMap={NOTES_STATUS_COLORS} variant="outlined" label={t(`notetaker.notesStatus.${meeting.notes_status}`)} />
        <Link href={meeting.meeting_url} target="_blank" rel="noopener noreferrer" variant="body2">
          {meeting.meeting_url}
        </Link>
      </Stack>
      {meeting.failure_reason && <Alert severity="error">{`${t('notetaker.detail.failure')}: ${meeting.failure_reason}`}</Alert>}
      {meeting.notes_error && <Alert severity="warning">{`${t('notetaker.detail.notesError')}: ${meeting.notes_error}`}</Alert>}
      {meeting.reviewed_by && (
        <Alert severity="success">
          {t('notetaker.detail.reviewedBy', { vars: { name: meeting.reviewed_by, time: at(meeting.reviewed_at) } })}
          {meeting.crm_activity_id && <Typography variant="body2">{t('notetaker.detail.savedToCrm')}</Typography>}
        </Alert>
      )}
      <Grid container spacing={2}>
        {rows.map(([label, value]) => (
          <Grid key={label} size={{ xs: 12, sm: 6, md: 4 }}>
            <InfoRow label={label} value={value} />
          </Grid>
        ))}
      </Grid>
    </Stack>
  );
}
