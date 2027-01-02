import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { SavedPod } from '@/hooks/useSavedPods';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { podCardText } from '@/utils/pod-card-text';
import { podDateLabel, podImageUrl, podPlaceLabel } from '@/utils/pod-format';

const THUMB = 56;

interface Props {
  pod: SavedPod;
  onOpen: (pod: SavedPod) => void;
  onUnsave: (pod: SavedPod) => void;
  busy?: boolean;
}

/** One compact saved pod: thumb, title, when and what it costs, and a bookmark
 * that removes it. mWeb twin: saved-items-page/SavedItemCard. */
export function SavedPodRow({ pod, onOpen, onUnsave, busy = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent, color: ink } = useThemeColors();
  const text = podCardText(pod, t);
  const image = podImageUrl(pod);
  const meta = [
    podDateLabel(pod),
    podPlaceLabel(pod),
    pod.zone_name,
    text.priceText,
    pod.no_of_spots ? text.spotsText : '',
    text.joiningText,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <SurfaceCard flexDirection="row" alignItems="center" gap={4} padding={12}>
      <XStack
        testID={`pod-card-${pod.pod_id}`}
        role="button"
        tabIndex={0}
        aria-label={[pod.pod_title, meta].join(', ')}
        onPress={() => onOpen(pod)}
        flex={1}
        alignItems="center"
        gap={12}
        pressStyle={PRESS_STYLE.surface}
      >
        <YStack
          width={THUMB}
          height={THUMB}
          borderRadius={radii.xs}
          overflow="hidden"
          backgroundColor="$soft"
          alignItems="center"
          justifyContent="center"
        >
          {image ? (
            <AppImage
              source={{ uri: image }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="cover"
            />
          ) : (
            <MaterialIcons name="event" size={26} color={accent} />
          )}
        </YStack>
        <YStack flex={1} minWidth={0} gap={2}>
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
            {pod.pod_title}
          </Text>
          {pod.pod_description ? (
            <Text fontSize={12} color="$muted" numberOfLines={1}>
              {pod.pod_description}
            </Text>
          ) : null}
          <Text fontSize={13} color="$muted">
            {meta}
          </Text>
        </YStack>
      </XStack>
      <XStack
        testID={`saved-unsave-${pod.id}`}
        role="button"
        tabIndex={0}
        aria-label={t('mweb.saved.removeFromSaved', { vars: { title: pod.pod_title } })}
        aria-disabled={busy}
        disabled={busy}
        opacity={busy ? 0.6 : 1}
        onPress={() => onUnsave(pod)}
        width={44}
        height={44}
        alignItems="center"
        justifyContent="center"
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="bookmark" size={22} color={ink} />
      </XStack>
    </SurfaceCard>
  );
}
