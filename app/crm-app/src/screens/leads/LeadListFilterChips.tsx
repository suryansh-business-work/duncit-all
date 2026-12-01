import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE, RADII } from '@/constants/design';
import type { LeadFilterChip, LeadFilterKey } from '@/features/leads-list/filterFields';
import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';

/** How tall a chip draws; its touch area is still a full touch target. */
const CHIP_HEIGHT = 36;

interface Props {
  chips: readonly LeadFilterChip[];
  onRemove: (key: LeadFilterKey) => void;
  onClear: () => void;
}

/** Every applied filter as a chip to take off, plus Clear all — the portal's active-filter chips. */
export function LeadListFilterChips({ chips, onRemove, onClear }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (chips.length === 0) return null;
  return (
    <XStack
      flexWrap="wrap"
      alignItems="center"
      gap="$2"
      role="group"
      aria-label={t('shell.table.filters')}
      testID="lead-filter-chips"
    >
      {chips.map((chip) => (
        <XStack
          key={chip.key}
          accessible
          role="button"
          aria-label={`${chip.label}. ${t('shell.table.clearFilter')}`}
          onPress={() => {
            haptics.tap();
            onRemove(chip.key);
          }}
          minHeight={CHIP_HEIGHT}
          hitSlop={(MOBILE.touch - CHIP_HEIGHT) / 2}
          maxWidth="100%"
          alignItems="center"
          gap="$1.5"
          paddingHorizontal="$3"
          borderRadius={RADII.pill}
          backgroundColor="$primarySoft"
          pressStyle={{ backgroundColor: '$hover' }}
          testID={`lead-filter-chip-${chip.key}`}
        >
          <Text flexShrink={1} color="$onPrimarySoft" fontSize="$3" numberOfLines={1}>
            {chip.label}
          </Text>
          <MaterialIcons name="close" size={MOBILE.iconSm} color={theme.onPrimarySoft?.val} />
        </XStack>
      ))}
      <DuncitButton
        label={t('shell.table.clearAll')}
        onPress={onClear}
        variant="ghost"
        size="sm"
        testID="lead-filter-chips-clear"
      />
    </XStack>
  );
}
