import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { CategoryBreadcrumb } from '@/components/CategoryBreadcrumb';
import { PodHostStatus } from '@/components/details/PodHostStatus';
import { AIRY_SPACE } from '@/components/ui-standard';
import { TourAnchor } from '@/tours/TourAnchor';
import type { PodDetail } from '@/hooks/useDetails';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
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
      gap={8}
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

/** The pod's title block — the facts the tour's first step names (price · mode ·
 * when), the title, who hosts it and what kind of pod it is. Sits on the page
 * ground rather than in a card. RN twin of mWeb's PodOverview. */
export function PodInfo({
  pod,
  categoryCrumbs,
  isHost = false,
  onStatusAdded,
}: Readonly<{
  pod: PodDetail;
  categoryCrumbs: readonly string[];
  /** The viewer is one of this pod's hosts — only they get "Add status". */
  isHost?: boolean;
  onStatusAdded?: () => Promise<void>;
}>) {
  const { t } = useTranslation();
  const { color, danger, warning, info, success } = useThemeColors();
  const host = pod.host_names.join(', ');
  const isVirtual = pod.pod_mode === 'VIRTUAL';
  const time = podTimeChip(pod.pod_date_time, pod.pod_end_date_time, t);
  const tone: Record<TimeTone, string> = { error: danger, warning, info, success };
  const timeTone = time ? tone[time.tone] : color;

  return (
    <YStack testID="pod-info" paddingHorizontal={AIRY_SPACE.gutter} gap={16}>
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
      <YStack gap={8}>
        <Text
          role="heading"
          testID="pod-info-title"
          fontSize={28}
          lineHeight={32}
          fontWeight="700"
          letterSpacing={-0.4}
          color="$color"
        >
          {pod.pod_title}
        </Text>
        {host ? (
          <Text testID="pod-info-host" fontSize={14} lineHeight={20} color="$muted">
            {t('mweb.podDetails.hostedBy', { vars: { names: host } })}
          </Text>
        ) : null}
        <CategoryBreadcrumb crumbs={categoryCrumbs} />
      </YStack>
      {isHost && onStatusAdded ? <PodHostStatus podId={pod.id} onAdded={onStatusAdded} /> : null}
    </YStack>
  );
}
