import { Text, XStack, YStack } from 'tamagui';

import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import type { ClubHostDetail } from '@/hooks/useClubHostDetail';
import { useTranslation } from '@/hooks/useTranslation';
import { ScoreBar } from './ScoreBar';

/**
 * This month's Host Performance Score so far, the facts behind it, and the
 * finished months the monthly job has snapshotted (oldest first). The twin of
 * the console's HostScoreCard (rule 27).
 */
export function HostScoreCard({ host }: Readonly<{ host: ClubHostDetail }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const lastPod = host.last_pod_at ? formatDate(host.last_pod_at) : '';

  return (
    <YStack gap={16}>
      <YStack gap={8}>
        <GroupLabel title={t('clubAdmin.hosts.scoreTitle')} />
        <SurfaceCard testID="club-host-score" gap={8}>
          <ScoreBar score={host.score} testID="club-host-score-bar" large />
          <Text testID="club-host-score-caption" fontSize={14} color="$color">
            {t('clubAdmin.hosts.scoreCaption', {
              vars: { done: host.completed_this_month, target: host.monthly_target },
            })}
          </Text>
          <Text fontSize={12} color="$muted">
            {t('clubAdmin.hosts.scoreHint')}
          </Text>
          <Text testID="club-host-last-pod" fontSize={14} color="$color">
            {t('clubAdmin.hosts.lastPodLine', {
              vars: { date: lastPod || t('clubAdmin.hosts.noPodYet') },
            })}
          </Text>
          <Text testID="club-host-upcoming" fontSize={14} color="$color">
            {t('clubAdmin.hosts.upcomingLine', { vars: { count: host.upcoming_count } })}
          </Text>
        </SurfaceCard>
      </YStack>
      <YStack gap={8}>
        <GroupLabel title={t('clubAdmin.hosts.historyTitle')} />
        <SurfaceCard testID="club-host-history" gap={8}>
          {host.score_history.length === 0 ? (
            <Text testID="club-host-history-empty" fontSize={13} color="$muted">
              {t('clubAdmin.hosts.historyEmpty')}
            </Text>
          ) : (
            host.score_history.map((point) => (
              <XStack
                key={point.period}
                testID={`club-host-history-${point.period}`}
                justifyContent="space-between"
                gap={12}
              >
                <Text fontSize={14} color="$muted">
                  {`${point.period} · ${t('clubAdmin.hosts.scorePercent', { vars: { score: point.score } })}`}
                </Text>
                <Text fontSize={14} fontWeight="700" color="$color" textAlign="right">
                  {t('clubAdmin.hosts.historyRow', {
                    vars: { done: point.completed, target: point.target },
                  })}
                </Text>
              </XStack>
            ))
          )}
        </SurfaceCard>
      </YStack>
    </YStack>
  );
}
