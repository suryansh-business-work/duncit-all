import { Text, YStack } from 'tamagui';
import { waKindKey } from '@duncit/utils';

import { Card } from '@/components/Card';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StatGrid } from '@/components/StatGrid';
import type { BroadcastRowData } from '@/features/wa-leads/types';
import { reasonText } from '@/features/wa/reasonText';
import { waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';
import { FactRow } from '@/screens/wa/FactRow';
import { WaMediaPreview } from '@/screens/wa/WaMediaPreview';
import { BroadcastProgress } from './BroadcastProgress';

/** A bulk send's counters, its message, and why it is paused when it is. */
export function BroadcastSummary({ broadcast }: Readonly<{ broadcast: BroadcastRowData }>) {
  const { t } = useTranslation();
  const kind = t(waKindKey(broadcast.kind));
  const times = [
    { label: t('shell.common.created'), at: broadcast.created_at },
    { label: t('crmWaLeads.broadcast.startedAt'), at: broadcast.started_at },
    { label: t('crmWaLeads.broadcast.nextSend'), at: broadcast.next_send_at },
    { label: t('crmWaLeads.broadcast.finishedAt'), at: broadcast.finished_at },
  ].filter((item) => item.at);
  return (
    <YStack gap="$3">
      {broadcast.status === 'PAUSED' && broadcast.pause_reason ? (
        <StatusBox
          tone="warning"
          message={t('crmWaLeads.broadcast.pausedBecause', {
            vars: { reason: reasonText(t, broadcast.pause_reason) },
          })}
          testID="wa-pause-reason"
        />
      ) : null}
      <BroadcastProgress row={broadcast} />
      <StatGrid
        items={[
          { key: 'sent', label: t('crmWaLeads.broadcast.sent'), value: broadcast.sent },
          { key: 'pending', label: t('crmWaLeads.broadcast.pending'), value: broadcast.pending },
          { key: 'failed', label: t('crmWaLeads.broadcast.failed'), value: broadcast.failed },
          { key: 'skipped', label: t('crmWaLeads.broadcast.skipped'), value: broadcast.skipped },
          { key: 'replied', label: t('crmWaLeads.broadcast.replied'), value: broadcast.replied },
          { key: 'days', label: t('crmWaLeads.broadcast.daysLeft'), value: broadcast.days_left },
        ]}
      />
      <Card title={`${t('crmWaLeads.broadcast.message')} (${kind})`}>
        {broadcast.media_url ? (
          <WaMediaPreview
            kind={broadcast.kind}
            src={broadcast.media_url}
            name={broadcast.file_name ?? kind}
            alt={t('crmWaLeads.broadcast.mediaAlt', {
              vars: { name: broadcast.file_name ?? kind },
            })}
          />
        ) : null}
        {broadcast.text ? <Text selectable>{broadcast.text}</Text> : null}
        <FactRow
          label={t('crmWaLeads.broadcast.createdBy')}
          value={broadcast.created_by_name || t('crmWa.common.unknown')}
        />
        {broadcast.account_phone ? (
          <FactRow label={t('crmWaGen.accounts.sendFrom')} value={`+${broadcast.account_phone}`} />
        ) : null}
        {times.map((item) => (
          <FactRow key={item.label} label={item.label} value={waWhen(t, item.at)} />
        ))}
      </Card>
    </YStack>
  );
}
