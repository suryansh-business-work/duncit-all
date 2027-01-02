import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { cascadeRows, type CascadeLevel, type CascadeRow } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { OptionChipRow } from '@/components/home/HomeFilterParts';
import type { SearchCategory } from '@/hooks/useSearch';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface OptionsProps {
  row: CascadeRow<SearchCategory>;
  onSelect: (categoryId: string) => void;
}

/** What an open row offers: "All" and each option, or why there are none yet. */
function RowOptions({ row, onSelect }: Readonly<OptionsProps>) {
  const { t } = useTranslation();
  if (row.hintKey) {
    return (
      <Text testID="search-filter-hint" fontSize={13} color="$muted" paddingBottom={12}>
        {t(row.hintKey)}
      </Text>
    );
  }
  const options = [
    ['', t('mweb.common.all')] as const,
    ...row.options.map((option) => [option.id, option.name] as const),
  ] as readonly (readonly [string, string])[];
  return (
    <YStack paddingBottom={12}>
      <OptionChipRow
        testIDPrefix="search-filter-cat"
        options={options}
        value={row.value}
        onSelect={(id) => onSelect(id || row.allId)}
      />
    </YStack>
  );
}

interface Props {
  categories: SearchCategory[];
  categoryId: string;
  onSelect: (categoryId: string) => void;
}

/** Super Category / Category / Sub Category rows, one open at a time.
 * mWeb twin: search-page/CategoryCascadeRows. */
export function CategoryCascadeRows({ categories, categoryId, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const [openLevel, setOpenLevel] = useState<CascadeLevel | null>(null);
  return (
    <YStack>
      {cascadeRows(categories, categoryId).map((row, index) => {
        const open = openLevel === row.level;
        return (
          <YStack key={row.level} borderTopWidth={index > 0 ? 1 : 0} borderColor="$cardBorder">
            <XStack
              testID={`search-filter-row-${row.level.toLowerCase()}`}
              role="button"
              tabIndex={0}
              aria-label={[t(row.labelKey), row.selectedName].filter(Boolean).join(', ')}
              aria-expanded={open}
              onPress={() => setOpenLevel(open ? null : row.level)}
              minHeight={56}
              alignItems="center"
              justifyContent="space-between"
              gap={8}
              pressStyle={PRESS_STYLE.control}
            >
              <YStack flex={1}>
                <Text fontSize={15} fontWeight="600" color="$color">
                  {t(row.labelKey)}
                </Text>
                {row.selectedName ? (
                  <Text fontSize={12} color="$muted" numberOfLines={1}>
                    {row.selectedName}
                  </Text>
                ) : null}
              </YStack>
              <MaterialIcons
                name={open ? 'expand-more' : 'chevron-right'}
                size={22}
                color={muted}
              />
            </XStack>
            {open ? <RowOptions row={row} onSelect={onSelect} /> : null}
          </YStack>
        );
      })}
    </YStack>
  );
}
