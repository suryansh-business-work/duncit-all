import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodCategoryIcon, CreatePodHostCategory } from '../create-pod.types';
import { StartCategoryGrid } from './StartCategoryGrid';
import { StartRepeatList } from './StartRepeatList';
import { useRecentHostPods } from './useRecentHostPods';

/** The few host categories offered as quick starts; the rest are on What. */
const CATEGORY_LIMIT = 6;
const NO_ICONS: CreatePodCategoryIcon[] = [];

interface Props {
  hostCategories: readonly CreatePodHostCategory[];
  categoryIcons?: CreatePodCategoryIcon[];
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
  categoryIcons = NO_ICONS,
  currencySymbol,
  onRepeat,
  onCategory,
  onScratch,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const recent = useRecentHostPods();
  const categories = hostCategories.slice(0, CATEGORY_LIMIT);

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
      <DuncitButton
        testID="create-pod-start-scratch"
        label={t('mweb.createPod.start.scratch')}
        size="lg"
        fullWidth
        icon={<MaterialIcons name="add" size={20} color={onPrimary} />}
        onPress={onScratch}
      />
      {recent.loading ? <Spinner color="$primary" testID="create-pod-start-loading" /> : null}
      {recent.failed ? (
        <Text role="alert" fontSize={13} color="$danger" testID="create-pod-start-error">
          {t('mweb.createPod.start.recentFailed')}
        </Text>
      ) : null}
      {recent.pods.length > 0 ? (
        <YStack gap={8} testID="create-pod-start-repeat">
          <Text role="heading" fontSize={17} fontWeight="700" color="$color">
            {t('mweb.createPod.start.repeatTitle')}
          </Text>
          <Text fontSize={12} color="$muted">
            {t('mweb.createPod.start.repeatHint')}
          </Text>
          <StartRepeatList pods={recent.pods} currencySymbol={currencySymbol} onRepeat={onRepeat} />
        </YStack>
      ) : null}
      {categories.length > 0 ? (
        <YStack gap={8} testID="create-pod-start-categories">
          <Text role="heading" fontSize={17} fontWeight="700" color="$color">
            {t('mweb.createPod.start.categoriesTitle')}
          </Text>
          <StartCategoryGrid
            categories={categories}
            categoryIcons={categoryIcons}
            onPick={onCategory}
          />
        </YStack>
      ) : null}
    </YStack>
  );
}
