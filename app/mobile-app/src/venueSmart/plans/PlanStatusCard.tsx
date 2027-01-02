import { Text, XStack, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import type { VenuePlanStatus } from './useVenuePlan';

/** Which plan the venue is on, until when, and whether a chosen plan still waits for its money. */
export function PlanStatusCard({ status }: Readonly<{ status: VenuePlanStatus }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const name = (plan: string) => t(`venuePlans.plans.${plan}.name`);
  const line =
    status.status === 'ACTIVE'
      ? t('venuePlans.status.endsOn', { vars: { date: formatDate(status.ends_at) } })
      : t(`venuePlans.plans.${status.plan}.tagline`);
  return (
    <SurfaceCard testID="venue-plan-status" gap={8}>
      <YStack gap={2}>
        <Text fontSize={13} color="$muted">
          {t('venuePlans.status.current')}
        </Text>
        <XStack alignItems="center" justifyContent="space-between" gap={12}>
          <Text role="heading" fontSize={24} fontWeight="700" color="$color" flexShrink={1}>
            {name(status.plan)}
          </Text>
          {typeof status.days_left === 'number' ? (
            <Text
              testID="venue-plan-days"
              fontSize={12}
              fontWeight="600"
              color="$primary"
              backgroundColor="$soft"
              borderRadius={999}
              paddingHorizontal={10}
              paddingVertical={4}
              overflow="hidden"
            >
              {t('venuePlans.status.daysLeft', { vars: { days: status.days_left } })}
            </Text>
          ) : null}
        </XStack>
        <Text fontSize={14} color="$muted">
          {line}
        </Text>
      </YStack>
      {status.status === 'EXPIRED' && status.last_plan ? (
        <Text testID="venue-plan-ended" role="alert" fontSize={14} color="$color">
          {t('venuePlans.status.ended', {
            vars: { plan: name(status.last_plan), date: formatDate(status.ends_at) },
          })}
        </Text>
      ) : null}
      {status.payment_pending && status.requested_plan ? (
        <Text testID="venue-plan-pending" fontSize={14} color="$color">
          {t('venuePlans.status.pending', { vars: { plan: name(status.requested_plan) } })}
        </Text>
      ) : null}
      <Text fontSize={13} color="$muted">
        {t('venuePlans.status.change')}
      </Text>
    </SurfaceCard>
  );
}
