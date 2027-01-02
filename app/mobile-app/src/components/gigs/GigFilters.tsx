import { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, XStack, YStack } from 'tamagui';
import {
  GIG_FILTER_SETTLE_MS,
  settledGigFilter,
  type GigCategory,
  type GigJobFilter,
} from '@duncit/utils';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { GigCategoryStrip } from './GigCategoryStrip';
import { GigCityPill } from './GigCityPill';

interface Props {
  categories: readonly GigCategory[];
  value: GigJobFilter;
  onChange: (next: GigJobFilter) => void;
}

/**
 * One search bar with the city inside it, then the categories. The search
 * settles before it queries; the city is a pick from the admin Location list
 * (the viewer's selected city until they change it). mWeb twin: GigFilters.
 */
export function GigFilters({ categories, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const [search, setSearch] = useState(value.search ?? '');
  const settledSearch = useDebouncedValue(search, GIG_FILTER_SETTLE_MS);

  useEffect(() => {
    const next = settledGigFilter(value, settledSearch);
    if (next) onChange(next);
  }, [settledSearch, value, onChange]);

  return (
    <YStack gap={12}>
      <XStack
        alignItems="center"
        gap={8}
        minHeight={52}
        paddingLeft={16}
        paddingRight={8}
        borderRadius={999}
        backgroundColor="$surface"
      >
        <MaterialIcons name="search" size={22} color={muted} />
        <Input
          testID="gig-filter-search"
          value={search}
          onChangeText={setSearch}
          placeholder={t('gigJobs.board.search')}
          aria-label={t('gigJobs.board.search')}
          flex={1}
          minWidth={0}
          borderWidth={0}
          backgroundColor="transparent"
          paddingHorizontal={0}
        />
        <GigCityPill
          locationId={value.location_id ?? ''}
          onChange={(locationId) => onChange({ ...value, location_id: locationId })}
        />
      </XStack>
      <GigCategoryStrip
        categories={categories}
        value={value.category_id ?? ''}
        onChange={(categoryId) => onChange({ ...value, category_id: categoryId || null })}
      />
    </YStack>
  );
}
