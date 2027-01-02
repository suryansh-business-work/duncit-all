import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { coverImageUrl, isPodPast, podHistoryStatusKey } from '@duncit/utils';

import { WholePicture } from '@/components/WholePicture';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { appFormatter } from '@/utils/app-formatter';
import { formatTime } from '@/utils/date-format';
import { podHistoryGate, refundLabel, type PodMembership } from '@/utils/pod-history';

import { StatusPill } from './StatusPill';
import { statusTone } from './statusTone';

interface Props {
  item: PodMembership;
  onPress: () => void;
}

const THUMB = { width: 112, height: 63, radius: radii.xs };

/** One booking as a row: thumbnail, title, when and where, and its state.
 * mWeb twin: PodHistoryRow. */
export function PodHistoryRow({ item, onPress }: Readonly<Props>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const pod = item.pod;
  const when = pod?.pod_date_time;
  const past = isPodPast(when);
  const cover = coverImageUrl(pod?.pod_images_and_videos);
  const gate = podHistoryGate(item);
  const title = pod?.pod_title ?? t('mweb.podHistory.pod');
  const day = when ? appFormatter().formatPattern(when, 'dd MMM') : '';
  const seats =
    item.seats > 1 ? t('mweb.podHistory.seatsChip', { vars: { count: item.seats } }) : '';
  const details = (
    past ? [day, pod?.locality || pod?.zone_name] : [day, when ? formatTime(when) : '', seats]
  )
    .filter(Boolean)
    .join(' · ');
  const status = t(podHistoryStatusKey(item));
  const state = gate.showRefundState ? `${status} · ${refundLabel(gate.refundStatus, t)}` : status;

  return (
    <XStack
      testID={`pod-history-card-${item.id}`}
      role="button"
      tabIndex={0}
      aria-label={[title, details, state].filter(Boolean).join(', ')}
      onPress={onPress}
      gap={14}
      paddingVertical={10}
      alignItems="center"
      pressStyle={PRESS_STYLE.row}
    >
      <YStack
        width={THUMB.width}
        height={THUMB.height}
        borderRadius={THUMB.radius}
        overflow="hidden"
        backgroundColor="$soft"
        alignItems="center"
        justifyContent="center"
      >
        {cover ? (
          <WholePicture uri={cover} />
        ) : (
          <MaterialIcons name="event" size={24} color={muted} />
        )}
      </YStack>
      <YStack flex={1} minWidth={0}>
        <Text fontSize={15} fontWeight="700" color="$color" numberOfLines={1}>
          {title}
        </Text>
        <Text fontSize={14} color="$muted" numberOfLines={1} marginBottom={6}>
          {details}
        </Text>
        <StatusPill tone={statusTone(item.status, past)} label={state} />
      </YStack>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </XStack>
  );
}
