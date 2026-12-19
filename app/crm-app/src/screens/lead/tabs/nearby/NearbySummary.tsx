import { Text, XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';
import {
  nearbyCentreSourceText,
  nearbyCentreText,
  nearbyCountText,
  type StrategicTranslate,
} from '@duncit/utils';

import type { NearbyMap } from '@/features/nearby/nearbyTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { OnboardingStatusChip, ScoreChip, TypeChip } from '../strategic/StrategicChips';
import { TabAlert } from '../TabAlert';

/** What the list is now, one short line each; empty for a list nobody has made. */
function summaryLines(t: StrategicTranslate, map: NearbyMap): string[] {
  const { refreshed_at, refreshed_by, next_refresh_at, in_progress, truncated } = map;
  if (!refreshed_at) return [];
  return [
    nearbyCountText(t, map),
    in_progress > 0 ? t('strategic.nearby.inProgressCount', { count: in_progress }) : '',
    truncated ? t('strategic.nearby.truncated') : '',
    t('strategic.nearby.refreshed', {
      vars: { date: formatDateTime(refreshed_at), name: refreshed_by },
    }),
    next_refresh_at
      ? t('strategic.nearby.nextRefresh', { vars: { date: formatDateTime(next_refresh_at) } })
      : '',
  ].filter(Boolean);
}

/** Whose neighbourhood this is, the address it is measured from, and what was found. */
export function NearbySummary({ map }: Readonly<{ map: NearbyMap }>) {
  const { t } = useTranslation();
  const { anchor, centre } = map;
  const address = centre
    ? [centre.label, nearbyCentreText(t, centre)].filter(Boolean).join(', ')
    : '';
  return (
    <YStack gap="$2" testID="nearby-summary">
      <Text fontWeight="700" fontSize="$5" role="heading">
        {anchor.name}
      </Text>
      <XStack gap="$2" flexWrap="wrap">
        <TypeChip type={anchor.entity_type} />
        <OnboardingStatusChip status={anchor.onboarding_status} />
        <ScoreChip label={t('strategic.anchor.quality')} score={anchor.quality_score} />
      </XStack>
      {centre ? (
        <Text testID="nearby-centre">
          {`${t('strategic.nearby.centre.label')}: ${address} (${nearbyCentreSourceText(t, centre)})`}
        </Text>
      ) : null}
      {map.status === 'UNRESOLVED' ? (
        <TabAlert tone="warning" testID="nearby-unverified">
          <Text fontWeight="700">{t('strategic.nearby.verify.title')}</Text>
          <Text>{t('strategic.nearby.verify.body')}</Text>
        </TabAlert>
      ) : null}
      {map.status === 'NEVER' && !map.can_manage ? (
        <Text>{t('strategic.nearby.readOnlyNever')}</Text>
      ) : null}
      {summaryLines(t, map).map((line) => (
        <Text key={line} color="$muted" fontSize="$2">
          {line}
        </Text>
      ))}
    </YStack>
  );
}
