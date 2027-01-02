import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { coverImageUrl, podHistoryStatusKey } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { DateBlock } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { appFormatter } from '@/utils/app-formatter';
import type { PodMembership } from '@/utils/pod-history';
import { formatDateTime } from '@/utils/date-format';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { Chip, STATUS_CHIP } from './PodHistoryDetails/detailsParts';
import { PodHistoryCover } from './PodHistoryCover';

/** One booking in the list: its photo first, then the day, the title and when
 * it was joined. RN twin of mWeb's PodHistoryListCard. */
export function PodHistoryCard({
  item,
  onPress,
}: Readonly<{ item: PodMembership; onPress: () => void }>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const pod = item.pod;
  const when = pod?.pod_date_time;
  const formatter = appFormatter();
  const title = pod?.pod_title ?? t('mweb.podHistory.pod');
  const status = t(podHistoryStatusKey(item));
  const joined = t('mweb.podHistory.joinedOn', {
    vars: { date: formatDateTime(item.joined_at) },
  });
  // One spoken name for the whole card, title first — what mWeb's link reads.
  const label = [title, status, when ? formatDateTime(when) : '', joined]
    .filter(Boolean)
    .join(', ');

  return (
    <SurfaceCard padding={0} borderRadius={radii.xl} overflow="hidden">
      <YStack
        testID={`pod-history-card-${item.id}`}
        role="button"
        tabIndex={0}
        aria-label={label}
        onPress={onPress}
        pressStyle={PRESS_STYLE.row}
      >
        <PodHistoryCover uri={coverImageUrl(pod?.pod_images_and_videos)}>
          <Chip label={status} tone={STATUS_CHIP[item.status].tone} />
        </PodHistoryCover>
        <XStack gap={12} padding={spacing.card} alignItems="center">
          {when ? (
            <DateBlock
              day={formatter.formatPattern(when, 'dd')}
              month={formatter.formatPattern(when, 'MMM')}
            />
          ) : null}
          <YStack flex={1} minWidth={0} gap={2}>
            <Text fontSize={17} fontWeight="700" color="$color" numberOfLines={1}>
              {title}
            </Text>
            {when ? (
              <Text fontSize={13} color="$muted">
                {formatDateTime(when)}
              </Text>
            ) : null}
            <Text fontSize={12} color="$muted">
              {joined}
            </Text>
          </YStack>
          <MaterialIcons name="chevron-right" size={22} color={muted} />
        </XStack>
      </YStack>
    </SurfaceCard>
  );
}
