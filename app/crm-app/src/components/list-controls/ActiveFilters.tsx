import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';
import { formatDate } from '@duncit/datetime';
import { tableFilterLabel, type TableFilterValue } from '@duncit/utils';

import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListField } from './listFields';

interface Props {
  fields: readonly ListField[];
  filters: readonly TableFilterValue[];
  onChange: (filters: readonly TableFilterValue[]) => void;
  testID: string;
}

const CHIP_HEIGHT = 32;

/** A filter's raw value as the reader knows it: a formatted date, an option's label. */
function displayValue(field: ListField | undefined, value: string): string {
  if (field?.type === 'date') return formatDate(value) || value;
  if (field?.type === 'enum') {
    return field.options.find((option) => option.value === value)?.label ?? value;
  }
  return value;
}

/** The filters in force, each a chip that removes itself, and Clear all. */
export function ActiveFilters({ fields, filters, onChange, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (filters.length === 0) return null;
  return (
    <XStack
      flexWrap="wrap"
      alignItems="center"
      gap="$2"
      role="group"
      aria-label={t('shell.table.filters')}
      testID={testID}
    >
      {filters.map((filter) => {
        const field = fields.find((entry) => entry.field === filter.field);
        const label = tableFilterLabel({
          header: field?.label ?? filter.field,
          filter,
          display: (value) => displayValue(field, value),
          t,
        });
        return (
          <XStack
            key={filter.field}
            role="button"
            aria-label={`${t('shell.table.clearFilter')} ${label}`}
            onPress={() => onChange(filters.filter((entry) => entry.field !== filter.field))}
            minHeight={CHIP_HEIGHT}
            hitSlop={(MOBILE.touch - CHIP_HEIGHT) / 2}
            paddingHorizontal="$2.5"
            gap="$1.5"
            alignItems="center"
            borderRadius={RADII.pill}
            backgroundColor="$primarySoft"
            testID={`${testID}-${filter.field}`}
          >
            <Text color="$onPrimarySoft" fontSize="$2" fontWeight="600" flexShrink={1}>
              {label}
            </Text>
            <MaterialIcons name="close" size={16} color={theme.onPrimarySoft?.val} />
          </XStack>
        );
      })}
      <Text
        role="button"
        color="$accentText"
        fontWeight="600"
        paddingVertical="$2"
        onPress={() => onChange([])}
        testID={`${testID}-clear`}
      >
        {t('shell.table.clearAll')}
      </Text>
    </XStack>
  );
}
