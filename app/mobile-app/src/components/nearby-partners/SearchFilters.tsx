import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { POD_REQUEST_MAX_RADIUS_KM } from '@duncit/utils';

import { AppSlider } from '@/components/AppSlider';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { SelectChip } from '@/components/venue-availability/SelectChip';
import { useCategoryTree } from '@/hooks/useCategoryTree';
import type { NearbySearchState } from '@/hooks/useNearbySearch';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  state: NearbySearchState;
}

/**
 * Two pills — the radius (0–10 km, half-km steps) and the categories (several
 * may be on, none means all) — each set in its own sheet. The chips are the
 * Category level, the one hosts and venues are both tagged at. mWeb twin: nearby-partners-page/SearchFilters.
 */
export function SearchFilters({ state }: Readonly<Props>) {
  const { t } = useTranslation();
  const { categories } = useCategoryTree();
  const { color: ink } = useThemeColors();
  const [sheet, setSheet] = useState<'radius' | 'category' | null>(null);
  const options = useMemo(
    () =>
      categories
        .filter((row) => row.level === 'CATEGORY')
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name)),
    [categories],
  );
  const selected = useMemo(() => new Set(state.categoryIds), [state.categoryIds]);
  const kmLabel = t('podRequests.radiusValue', { vars: { km: state.radiusKm } });

  const pickedName = options.find((row) => selected.has(row.id))?.name;
  let categoryPill = t('podRequests.allCategories');
  if (selected.size === 1 && pickedName) categoryPill = pickedName;
  else if (selected.size > 0) categoryPill = `${t('podRequests.categoryLabel')} · ${selected.size}`;
  const close = () => setSheet(null);
  const chevron = <MaterialIcons name="keyboard-arrow-down" size={18} color={ink} />;

  const toggle = (id: string) =>
    state.setCategoryIds(
      selected.has(id) ? state.categoryIds.filter((row) => row !== id) : [...state.categoryIds, id],
    );

  return (
    <XStack gap={8} flexWrap="wrap" testID="nearby-search-filters">
      <DuncitButton
        testID="nearby-radius-open"
        label={`${t('podRequests.radiusLabel')} ${kmLabel}`}
        variant="outline"
        tone="neutral"
        size="sm"
        iconAfter={chevron}
        onPress={() => setSheet('radius')}
      />
      <DuncitButton
        testID="nearby-category-open"
        label={categoryPill}
        variant="outline"
        tone="neutral"
        size="sm"
        iconAfter={chevron}
        onPress={() => setSheet('category')}
      />
      <DuncitDialog
        open={sheet === 'radius'}
        onClose={close}
        testID="nearby-radius-sheet"
        title={t('podRequests.radiusLabel')}
        closeLabel={t('mweb.common.close')}
      >
        <YStack gap={16} padding={16}>
          <Text
            testID="nearby-radius-value"
            fontSize={20}
            fontWeight="700"
            color="$color"
            textAlign="center"
          >
            {kmLabel}
          </Text>
          <AppSlider
            testID="nearby-radius"
            min={0}
            max={POD_REQUEST_MAX_RADIUS_KM}
            step={0.5}
            value={[state.radiusKm]}
            onValueChange={([next]) => state.setRadiusKm(next ?? state.radiusKm)}
            aria-label={t('podRequests.radiusLabel')}
            aria-valuetext={kmLabel}
          />
        </YStack>
      </DuncitDialog>
      <DuncitDialog
        open={sheet === 'category'}
        onClose={close}
        testID="nearby-category-sheet"
        title={t('podRequests.categoryLabel')}
        closeLabel={t('mweb.common.close')}
      >
        <XStack
          gap={8}
          padding={16}
          flexWrap="wrap"
          role="group"
          aria-label={t('podRequests.categoryLabel')}
        >
          <SelectChip
            testID="nearby-category-all"
            role="checkbox"
            label={t('podRequests.allCategories')}
            selected={selected.size === 0}
            onPress={() => state.setCategoryIds([])}
          />
          {options.map((category) => (
            <SelectChip
              key={category.id}
              testID={`nearby-category-${category.id}`}
              role="checkbox"
              label={category.name}
              selected={selected.has(category.id)}
              onPress={() => toggle(category.id)}
            />
          ))}
        </XStack>
      </DuncitDialog>
    </XStack>
  );
}
