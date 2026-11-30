import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { CategoryBreadcrumb } from '@/components/CategoryBreadcrumb';
import { PodHostStatus } from '@/components/details/PodHostStatus';
import { PodMetaRow } from '@/components/details/PodMetaRow';
import { PodQuickStats } from '@/components/details/PodQuickStats';
import { TourAnchor } from '@/tours/TourAnchor';
import type { PodDetail } from '@/hooks/useDetails';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { podSeatsTaken } from '@duncit/utils';
import { podModeLabel, podPriceLabel, podTimeChip, type TimeTone } from '@/utils/pod-format';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** The time chip's icon per tone: over, running, or counting down. */
const TIME_ICONS: Record<TimeTone, IconName> = {
  error: 'event-busy',
  success: 'play-circle-outline',
  warning: 'hourglass-bottom',
  info: 'hourglass-bottom',
};

/** A 12% tint of a token colour, for a calm tonal pill (hex tokens only). */
const tint = (hex: string) => `${hex}1f`;

/** A pill with an optional icon. `fill`/`fg` default to the surface pill. */
function Chip({
  icon,
  label,
  fill = '$surface',
  fg = '$color',
  iconColor,
  testID,
}: Readonly<{
  icon?: IconName;
  label: string;
  fill?: string;
  fg?: string;
  iconColor?: string;
  testID?: string;
}>) {
  return (
    <XStack
      testID={testID}
      alignItems="center"
      gap={6}
      height={32}
      borderRadius={999}
      paddingHorizontal={12}
      backgroundColor={fill}
    >
      {icon ? <MaterialIcons name={icon} size={16} color={iconColor} /> : null}
      <Text fontSize={13} fontWeight="600" color={fg}>
        {label}
      </Text>
    </XStack>
  );
}

/** The pod's title block — title, who hosts it, what kind of pod it is, the
 * facts the tour's first step names (price · mode · when) and how full it is.
 * Sits on the page ground rather than in a card. RN twin of mWeb's PodOverview.
 * Detailed sections live in PodAccordions. */
export function PodInfo({
  pod,
  categoryCrumbs,
  isHost = false,
  onStatusAdded,
  isExpired = false,
}: Readonly<{
  pod: PodDetail;
  categoryCrumbs: readonly string[];
  /** The viewer is one of this pod's hosts — only they get "Add status". */
  isHost?: boolean;
  onStatusAdded?: () => Promise<void>;
  /** The pod is over: its stats say how many joined, not what is left. */
  isExpired?: boolean;
}>) {
  const { t } = useTranslation();
  const { color, danger, warning, info, success } = useThemeColors();
  const host = pod.host_names.join(', ');
  const isVirtual = pod.pod_mode === 'VIRTUAL';
  const time = podTimeChip(pod.pod_date_time, pod.pod_end_date_time, t);
  const tone: Record<TimeTone, string> = { error: danger, warning, info, success };
  const timeTone = time ? tone[time.tone] : color;

  return (
    <YStack testID="pod-info" paddingHorizontal={16} paddingTop={20} gap={12}>
      <XStack gap={12} justifyContent="space-between" alignItems="flex-start">
        <YStack gap={4} flex={1} minWidth={0}>
          <Text
            role="heading"
            testID="pod-info-title"
            fontSize={24}
            lineHeight={29}
            fontWeight="600"
            color="$color"
          >
            {pod.pod_title}
          </Text>
          {host ? (
            <Text testID="pod-info-host" fontSize={14} color="$muted" numberOfLines={1}>
              {t('mweb.podDetails.hostedBy', { vars: { names: host } })}
            </Text>
          ) : null}
        </YStack>
        {isHost && onStatusAdded ? <PodHostStatus podId={pod.id} onAdded={onStatusAdded} /> : null}
      </XStack>
      {categoryCrumbs.length > 0 ? (
        <PodMetaRow icon="category">
          <CategoryBreadcrumb crumbs={categoryCrumbs} />
        </PodMetaRow>
      ) : null}
      {/* The chip row carries all three facts the tour step names, in its order:
          price, Physical/Virtual, and when it runs. */}
      <TourAnchor tour="pod-details" anchor="pod-summary">
        <XStack gap={8} flexWrap="wrap">
          <Chip
            testID="pod-info-price-chip"
            label={podPriceLabel(pod, t)}
            fill="$primarySoft"
            fg="$accent"
          />
          <Chip
            testID="pod-info-mode-chip"
            icon={isVirtual ? 'videocam' : 'place'}
            iconColor={color}
            label={podModeLabel(pod.pod_mode, t)}
          />
          {time ? (
            <Chip
              testID="pod-info-time-chip"
              icon={TIME_ICONS[time.tone]}
              iconColor={timeTone}
              label={time.label}
              fill={tint(timeTone)}
            />
          ) : null}
        </XStack>
      </TourAnchor>
      <PodQuickStats
        spotsTaken={podSeatsTaken(pod)}
        spotsTotal={pod.no_of_spots}
        isExpired={isExpired}
      />
    </YStack>
  );
}
