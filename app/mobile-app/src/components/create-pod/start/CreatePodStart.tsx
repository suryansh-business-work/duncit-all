import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { categoryTileName, formatMoney, hostCategoryKeyOf } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodHostCategory } from '../create-pod.types';
import { useRecentHostPods, type RecentHostPod } from './useRecentHostPods';

/** The few host categories offered as quick starts; the rest are on What. */
const CATEGORY_LIMIT = 6;

interface Props {
  hostCategories: readonly CreatePodHostCategory[];
  currencySymbol: string;
  /** Host Again on one of the host's own pods. */
  onRepeat: (podId: string) => void;
  /** Open the stepper with this category already picked on What. */
  onCategory: (categoryKey: string) => void;
  onScratch: () => void;
}

/**
 * "How do you want to start?" — a new pod's first screen: repeat one of the
 * host's latest pods (Host Again, which opens on the date), start from one of
 * their categories, or start from scratch. Nothing is saved until the host
 * picks. Past pods that cannot be read say so and leave the other starts
 * open. mWeb twin: CreatePodStart.
 */
export function CreatePodStart({
  hostCategories,
  currencySymbol,
  onRepeat,
  onCategory,
  onScratch,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary, muted } = useThemeColors();
  const recent = useRecentHostPods();
  const categories = hostCategories.slice(0, CATEGORY_LIMIT);
  const podLine = (pod: RecentHostPod) =>
    [
      t('mweb.createPod.start.spots', { count: pod.no_of_spots }),
      pod.pod_type === 'FREE'
        ? t('mweb.createPod.summaryFree')
        : formatMoney(pod.pod_amount, { symbol: currencySymbol }),
    ].join(' · ');

  return (
    <YStack gap={20} padding={16} testID="create-pod-start">
      <YStack gap={4}>
        <Text role="heading" fontSize={24} fontWeight="700" color="$color">
          {t('mweb.createPod.start.title')}
        </Text>
        <Text fontSize={14} color="$muted">
          {t('mweb.createPod.start.subtitle')}
        </Text>
      </YStack>
      {recent.loading ? <Spinner color="$primary" testID="create-pod-start-loading" /> : null}
      {recent.failed ? (
        <Text role="alert" fontSize={13} color="$danger" testID="create-pod-start-error">
          {t('mweb.createPod.start.recentFailed')}
        </Text>
      ) : null}
      {recent.pods.length > 0 ? (
        <YStack gap={8} testID="create-pod-start-repeat">
          <Text role="heading" fontSize={15} fontWeight="700" color="$color">
            {t('mweb.createPod.start.repeatTitle')}
          </Text>
          {recent.pods.map((pod) => (
            <SurfaceCard key={pod.id}>
              <XStack
                testID={`create-pod-start-repeat-${pod.id}`}
                role="button"
                tabIndex={0}
                aria-label={`${pod.pod_title}, ${podLine(pod)}`}
                onPress={() => onRepeat(pod.id)}
                alignItems="center"
                gap={12}
                minHeight={44}
                pressStyle={PRESS_STYLE.control}
              >
                <MaterialIcons name="repeat" size={22} color={primary} aria-hidden />
                <YStack flex={1} gap={2}>
                  <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
                    {pod.pod_title}
                  </Text>
                  <Text fontSize={12} color="$muted" numberOfLines={1}>
                    {podLine(pod)}
                  </Text>
                </YStack>
                <MaterialIcons name="chevron-right" size={20} color={muted} aria-hidden />
              </XStack>
            </SurfaceCard>
          ))}
          <Text fontSize={12} color="$muted">
            {t('mweb.createPod.start.repeatHint')}
          </Text>
        </YStack>
      ) : null}
      {categories.length > 0 ? (
        <YStack gap={8} testID="create-pod-start-categories">
          <Text role="heading" fontSize={15} fontWeight="700" color="$color">
            {t('mweb.createPod.start.categoriesTitle')}
          </Text>
          <XStack flexWrap="wrap" gap={8}>
            {categories.map((category) => {
              const key = hostCategoryKeyOf(category);
              return (
                <DuncitButton
                  key={key}
                  testID={`create-pod-start-category-${key}`}
                  label={categoryTileName(category)}
                  variant="outline"
                  tone="neutral"
                  size="sm"
                  onPress={() => onCategory(key)}
                />
              );
            })}
          </XStack>
        </YStack>
      ) : null}
      <DuncitButton
        testID="create-pod-start-scratch"
        label={t('mweb.createPod.start.scratch')}
        variant="outline"
        size="lg"
        fullWidth
        onPress={onScratch}
      />
    </YStack>
  );
}
