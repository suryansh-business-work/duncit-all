import type { ReactNode } from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import PhoneIcon from '@mui/icons-material/Phone';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import EditNoteIcon from '@mui/icons-material/EditNote';
import { DuncitButton } from '@duncit/buttons';
import { InfoRow, PlatformIcons } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import type { EngagementPartner } from '../../../lib/queries';
import type { EngagementFormat } from '../../../lib/format';

interface Props {
  partner: EngagementPartner;
  format: EngagementFormat;
  starting: boolean;
  onRecordedCall: () => void;
  onLogCall: () => void;
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Stack spacing={1} component="section" aria-label={title}>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, '& > *': { minWidth: 0, overflowWrap: 'anywhere' } }}>{children}</Box>
    </Stack>
  );
}

/** Who the partner is, how to reach them, and the numbers that say how engaged they are. */
export default function OverviewTab({ partner, format, starting, onRecordedCall, onLogCall }: Readonly<Props>) {
  const { t } = useTranslation();
  const canCall = Boolean(partner.user_id && partner.phone);
  const isBrand = partner.kind === 'BRAND';

  return (
    <Stack spacing={3} data-testid="partner-overview">
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {partner.phone ? (
          <DuncitButton component="a" href={`tel:${partner.phone}`} variant="contained" startIcon={<PhoneIcon />} data-testid="partner-call">
            {t('engagement.detail.overview.callNow', { vars: { phone: partner.phone } })}
          </DuncitButton>
        ) : (
          <Alert severity="info" data-testid="partner-no-phone">
            {t('engagement.detail.overview.noPhone')}
          </Alert>
        )}
        {canCall && (
          <DuncitButton variant="outlined" startIcon={<RecordVoiceOverIcon />} onClick={onRecordedCall} disabled={starting} title={t('engagement.detail.overview.recordedHint')} data-testid="partner-recorded-call">
            {t('engagement.detail.overview.recordedCall')}
          </DuncitButton>
        )}
        {partner.user_id && (
          <DuncitButton variant="outlined" startIcon={<EditNoteIcon />} onClick={onLogCall} data-testid="partner-log-call">
            {t('engagement.detail.overview.logCall')}
          </DuncitButton>
        )}
      </Stack>
      {!partner.user_id && (
        <Alert severity="warning" data-testid="partner-no-account">
          {t('engagement.detail.overview.noAccount')}
        </Alert>
      )}
      <Section title={t('engagement.detail.overview.contact')}>
        <InfoRow label={t('engagement.detail.overview.phone')} value={partner.phone || t('engagement.none')} />
        <InfoRow label={t('engagement.detail.overview.email')} value={partner.email || t('engagement.none')} />
        <InfoRow label={t('engagement.detail.overview.city')} value={partner.city || t('engagement.none')} />
        <InfoRow label={t('engagement.detail.overview.onboarded')} value={format.date(partner.onboarded_at)} />
        <InfoRow label={t('engagement.detail.overview.status')} value={partner.is_active ? t('engagement.detail.overview.activeStatus') : t('engagement.detail.overview.pausedStatus')} />
      </Section>
      <Section title={t('engagement.detail.overview.activity')}>
        <InfoRow label={t('engagement.detail.overview.lastActivity')} value={format.dateTime(partner.last_activity_at)} />
        <InfoRow label={t('engagement.detail.overview.lastSeen')} value={format.dateTime(partner.last_seen_at)} />
        <InfoRow label={t('engagement.detail.overview.lastEvent')} value={format.dateTime(partner.last_event_at)} />
        <InfoRow label={t('engagement.detail.overview.platforms')} value={<PlatformIcons platforms={partner.platforms} />} />
      </Section>
      <Section title={t('engagement.detail.overview.numbers')}>
        {isBrand ? (
          <>
            <InfoRow
              label={t('engagement.col.unitsSold')}
              value={t('engagement.detail.overview.sales', {
                vars: { units: format.count(partner.units_sold), orders: format.count(partner.orders_count), amount: format.money(partner.revenue) },
              })}
            />
            <InfoRow label={t('engagement.detail.overview.lastSale')} value={format.date(partner.last_sale_at)} />
          </>
        ) : (
          <>
            <InfoRow
              label={t('engagement.col.podsTotal')}
              value={t('engagement.detail.overview.pods', {
                vars: { total: format.count(partner.pods_total), conducted: format.count(partner.pods_conducted), upcoming: format.count(partner.pods_upcoming) },
              })}
            />
            <InfoRow label={t('engagement.detail.overview.lastPod')} value={format.date(partner.last_pod_at)} />
            <InfoRow label={t('engagement.detail.overview.nextPod')} value={format.date(partner.next_pod_at)} />
            {partner.kind === 'CLUB_ADMIN' && <InfoRow label={t('engagement.detail.overview.clubs')} value={format.count(partner.clubs_count)} />}
          </>
        )}
        <InfoRow
          label={t('engagement.detail.tabs.issues')}
          value={t('engagement.detail.overview.issues', { vars: { errors: format.count(partner.errors_30d), tickets: format.count(partner.open_tickets) } })}
        />
        <InfoRow label={t('engagement.detail.tabs.calls')} value={t('engagement.detail.overview.calls', { vars: { count: format.count(partner.calls_count) } })} />
        <InfoRow label={t('engagement.detail.overview.lastContacted')} value={format.dateTime(partner.last_contacted_at)} />
      </Section>
    </Stack>
  );
}
