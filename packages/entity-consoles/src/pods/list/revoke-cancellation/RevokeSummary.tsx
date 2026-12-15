import { Alert, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/datetime';
import { useTranslation } from '@duncit/shell';
import type { PodRevokePreview } from './queries';

const SLOT_KEY: Record<PodRevokePreview['slot_state'], string> = {
  NONE: 'admin.pods.revokeSlotNone',
  HELD: 'admin.pods.revokeSlotKept',
  RECLAIMABLE: 'admin.pods.revokeSlotKept',
  TAKEN: 'admin.pods.revokeSlotGone',
  MISSING: 'admin.pods.revokeSlotGone',
};

function Row({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ textAlign: 'end' }}>
        {value}
      </Typography>
    </Stack>
  );
}

/**
 * What the pod comes back as: why it was cancelled, when it runs, what happens
 * to its venue slot, and whether the minimum-guests rule will cancel it again.
 * Every figure is the server's — the same plan the reopen itself runs on.
 */
export default function RevokeSummary({ preview }: Readonly<{ preview: PodRevokePreview }>) {
  const { t } = useTranslation();
  const schedule = [preview.pod_date_time, preview.pod_end_date_time]
    .filter((v): v is string => !!v)
    .map((v) => formatDateTime(v))
    .join(' – ');
  const cutoff = preview.next_cutoff_at ? formatDateTime(preview.next_cutoff_at) : null;

  return (
    <Stack spacing={1} component="section" aria-label={t('admin.pods.revokeDetailsHeading')}>
      <Typography variant="subtitle2" component="h3">
        {t('admin.pods.revokeDetailsHeading')}
      </Typography>
      {preview.cancel_reason && <Row label={t('admin.pods.revokeCancelReason')} value={preview.cancel_reason} />}
      {preview.cancelled_at && <Row label={t('admin.pods.revokeCancelledAt')} value={formatDateTime(preview.cancelled_at)} />}
      {schedule && <Row label={t('admin.pods.revokeSchedule')} value={schedule} />}
      <Row label={t('admin.pods.revokeVenueSlot')} value={t(SLOT_KEY[preview.slot_state])} />
      {preview.min_paid_guests > 0 && (
        <Row
          label={t('admin.pods.revokePaidGuests')}
          value={t('admin.pods.revokePaidGuestsOfMin', {
            vars: { paid: String(preview.paid_guests), min: String(preview.min_paid_guests) },
          })}
        />
      )}
      {cutoff && <Row label={t('admin.pods.revokeNextCutoff')} value={cutoff} />}
      {preview.voided_booking_count > 0 && (
        <Typography variant="body2">
          {t('admin.pods.revokeVoided', { vars: { count: String(preview.voided_booking_count) } })}
        </Typography>
      )}
      {preview.auto_cancel_risk && cutoff && (
        <Alert severity="warning">
          {t('admin.pods.revokeAutoCancelRisk', {
            vars: { short: String(preview.min_paid_guests - preview.paid_guests), when: cutoff },
          })}
        </Alert>
      )}
      {preview.needs_venue_approval && <Alert severity="info">{t('admin.pods.revokeNeedsVenueApproval')}</Alert>}
    </Stack>
  );
}
