import { Text, XStack, YStack } from 'tamagui';
import { waPercent } from '@duncit/utils';

import { Card } from '@/components/Card';
import { ProgressLine } from '@/components/ProgressLine';
import type { WaSafety } from '@/features/wa/types';
import { waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';

const FULL = 100;
const NEARLY_FULL = 80;

function toneOf(pct: number): 'success' | 'warning' | 'danger' {
  if (pct >= FULL) return 'danger';
  return pct >= NEARLY_FULL ? 'warning' : 'success';
}

function UsageBar({
  label,
  used,
  limit,
  testID,
}: Readonly<{ label: string; used: number; limit: number; testID: string }>) {
  const { t } = useTranslation();
  const pct = waPercent(used, limit);
  return (
    <YStack gap="$1" testID={testID}>
      <XStack justifyContent="space-between" gap="$2">
        <Text flex={1}>{label}</Text>
        <Text fontWeight="700">{t('crmWaGen.safety.usedOf', { vars: { used, limit } })}</Text>
      </XStack>
      <ProgressLine value={pct} label={label} tone={toneOf(pct)} />
    </YStack>
  );
}

/** How much of today's limits is used, and when the next bulk message goes out. */
export function UsageBars({ safety }: Readonly<{ safety: WaSafety }>) {
  const { t } = useTranslation();
  return (
    <Card testID="wa-usage">
      <UsageBar
        label={t('crmWaGen.safety.today')}
        used={safety.sent_today}
        limit={safety.daily_limit}
        testID="wa-usage-today"
      />
      <UsageBar
        label={t('crmWaGen.safety.hour')}
        used={safety.sent_last_hour}
        limit={safety.hourly_limit}
        testID="wa-usage-hour"
      />
      <UsageBar
        label={t('crmWaGen.safety.newPeople')}
        used={safety.new_contacts_today}
        limit={safety.new_contacts_daily_limit}
        testID="wa-usage-new"
      />
      {safety.consecutive_failures > 0 ? (
        <Text color="$danger">
          {t('crmWaGen.safety.failures', { count: safety.consecutive_failures })}
        </Text>
      ) : null}
      {safety.next_send_at ? (
        <Text color="$muted" fontSize="$2">
          {t('crmWaGen.safety.nextSend', { vars: { date: waWhen(t, safety.next_send_at) } })}
        </Text>
      ) : null}
    </Card>
  );
}
