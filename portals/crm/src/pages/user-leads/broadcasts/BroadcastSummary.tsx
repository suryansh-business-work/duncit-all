import { Alert, Grid, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { InfoRow, SectionCard, StatCard } from '@duncit/ui';
import { waKindKey } from '@duncit/utils';
import { reasonText } from '../../../components/wa-shared/reasonText';
import MediaPreview from '../../../components/wa-shared/WaMediaField/MediaPreview';
import type { BroadcastRow } from '../waLeads.gql';
import BroadcastProgress from './BroadcastProgress';

/** A bulk send's counters, its message, and why it is paused when it is. */
export default function BroadcastSummary({ broadcast }: Readonly<{ broadcast: BroadcastRow }>) {
  const { t } = useTranslation();
  const tiles = [
    { key: 'sent', label: t('crmWaLeads.broadcast.sent'), value: broadcast.sent },
    { key: 'pending', label: t('crmWaLeads.broadcast.pending'), value: broadcast.pending },
    { key: 'failed', label: t('crmWaLeads.broadcast.failed'), value: broadcast.failed },
    { key: 'skipped', label: t('crmWaLeads.broadcast.skipped'), value: broadcast.skipped },
    { key: 'replied', label: t('crmWaLeads.broadcast.replied'), value: broadcast.replied },
    { key: 'days', label: t('crmWaLeads.broadcast.daysLeft'), value: broadcast.days_left },
  ];
  const times = [
    { key: 'created', label: t('shell.common.created'), at: broadcast.created_at },
    { key: 'started', label: t('crmWaLeads.broadcast.startedAt'), at: broadcast.started_at },
    { key: 'next', label: t('crmWaLeads.broadcast.nextSend'), at: broadcast.next_send_at },
    { key: 'finished', label: t('crmWaLeads.broadcast.finishedAt'), at: broadcast.finished_at },
  ].flatMap(({ at, ...item }) => (at ? [{ ...item, at }] : []));

  return (
    <Stack spacing={2}>
      {broadcast.status === 'PAUSED' && broadcast.pause_reason && (
        <Alert severity="warning" data-testid="wa-pause-reason">
          {t('crmWaLeads.broadcast.pausedBecause', { vars: { reason: reasonText(t, broadcast.pause_reason) } })}
        </Alert>
      )}
      <BroadcastProgress row={broadcast} />
      <Grid container spacing={1.5}>
        {tiles.map((tile) => (
          <Grid key={tile.key} size={{ xs: 6, sm: 4, md: 2 }}>
            <StatCard label={tile.label} value={tile.value} testId={`wa-broadcast-${tile.key}`} />
          </Grid>
        ))}
      </Grid>
      <SectionCard title={t('crmWaLeads.broadcast.message')} subtitle={t(waKindKey(broadcast.kind))}>
        <Stack spacing={1.5}>
          {broadcast.media_url && (
            <MediaPreview
              kind={broadcast.kind}
              src={broadcast.media_url}
              name={broadcast.file_name ?? ''}
              alt={t('crmWaLeads.broadcast.mediaAlt', { vars: { name: broadcast.file_name ?? t(waKindKey(broadcast.kind)) } })}
            />
          )}
          {broadcast.text && (
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
              {broadcast.text}
            </Typography>
          )}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <InfoRow label={t('crmWaLeads.broadcast.createdBy')} value={broadcast.created_by_name || t('crmWa.common.unknown')} />
            {broadcast.account_phone ? <InfoRow label={t('crmWaGen.accounts.sendFrom')} value={`+${broadcast.account_phone}`} /> : null}
            {times.map((item) => (
              <InfoRow key={item.key} label={item.label} value={formatDateTime(item.at)} />
            ))}
          </Stack>
        </Stack>
      </SectionCard>
    </Stack>
  );
}
