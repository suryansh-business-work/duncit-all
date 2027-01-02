import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { PodThumb } from '@/components/PodThumb';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import {
  bucketFill,
  bucketLabelKey,
  bucketTone,
  podPriceLabel,
  type StudioPod,
} from './studio-pods';
import { StudioPodNumbers } from './StudioPodNumbers';
import { hitSlopFor } from '@/utils/hit-slop';

interface StudioPodRowProps {
  pod: StudioPod;
  /** Start of the pod, already formatted in the admin's date/time settings —
   * the section formats every row with one formatter (rule 11). */
  when: string;
  /** Server-provided currency symbol; null uses the formatter's default. */
  currencySymbol: string | null;
  testID: string;
  /** Tap-through to the pod's detail; omitted, the row is not tappable. */
  onOpen?: () => void;
  /**
   * Opens the row's overflow sheet. Passed whenever the studio offers ANY
   * per-row action — the sheet itself decides which rows it draws, and shows a
   * closed Cancel with its reason rather than hiding it (rule 27, mWeb twin).
   */
  onOpenActions?: () => void;
}

/**
 * One pod in a studio list — the same row for a pod at your venue and a pod in
 * your club, because VenuePod and ClubPod carry the same fields.
 */
export function StudioPodRow({
  pod,
  when,
  currencySymbol,
  testID,
  onOpen,
  onOpenActions,
}: Readonly<StudioPodRowProps>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();

  const hosts = pod.host_names.filter(Boolean).join(', ');
  const price = podPriceLabel(pod, t, currencySymbol);
  const hostLine = (
    <Text fontSize={12} color="$muted" numberOfLines={1}>
      {t('mweb.studioPods.hosts')}: {hosts || t('mweb.studioPods.hostsNone')}
    </Text>
  );
  const numbers = <StudioPodNumbers pod={pod} price={price} testID={testID} />;

  return (
    <YStack
      testID={testID}
      role={onOpen ? 'button' : undefined}
      aria-label={onOpen ? pod.pod_title : undefined}
      onPress={onOpen}
      pressStyle={onOpen ? PRESS_STYLE.row : undefined}
      gap={8}
      paddingVertical={12}
    >
      <XStack alignItems="center" gap={12}>
        {pod.attendance ? <PodThumb testID={`${testID}-thumb`} url={pod.pod_image_url} /> : null}
        <YStack flex={1} gap={8}>
          <XStack alignItems="center" gap={8}>
            <Text flex={1} fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
              {pod.pod_title}
            </Text>
            {pod.is_test ? (
              <XStack
                testID={`${testID}-test`}
                paddingHorizontal={8}
                paddingVertical={4}
                borderRadius={999}
                backgroundColor="$soft"
              >
                <Text fontSize={12} fontWeight="600" color="$muted">
                  {t('mweb.studioPods.testEvent')}
                </Text>
              </XStack>
            ) : null}
            <XStack
              testID={`${testID}-state`}
              paddingHorizontal={8}
              paddingVertical={4}
              borderRadius={999}
              backgroundColor={bucketFill(pod.bucket)}
            >
              <Text fontSize={12} fontWeight="600" color={bucketTone(pod.bucket)}>
                {t(bucketLabelKey(pod.bucket))}
              </Text>
            </XStack>
            {onOpenActions ? (
              <XStack
                hitSlop={hitSlopFor(36)}
                testID={`${testID}-actions`}
                tabIndex={0}
                role="button"
                aria-label={t('mweb.hostManage.podActions')}
                onPress={onOpenActions}
                alignItems="center"
                justifyContent="center"
                width={36}
                height={36}
                borderRadius={999}
                pressStyle={PRESS_STYLE.ghost}
              >
                <MaterialIcons name="more-vert" size={20} color={ink} />
              </XStack>
            ) : null}
          </XStack>

          <Text fontSize={12} color="$muted" numberOfLines={1}>
            {pod.owner_name ? `${when} · ${pod.owner_name}` : when}
          </Text>
        </YStack>
      </XStack>

      {/* A Club Studio row reads its figures first, a venue row its hosts. */}
      {pod.attendance ? (
        <>
          {numbers}
          {hostLine}
        </>
      ) : (
        <>
          {hostLine}
          {numbers}
        </>
      )}
    </YStack>
  );
}
