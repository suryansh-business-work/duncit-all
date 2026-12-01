import { ScrollView } from 'react-native';
import { Text, XStack } from 'tamagui';

import { SelectChip } from '@/components/mobile/SelectChip';
import type { ListControlsState, ListField } from '@/components/list-controls';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

const NONE: readonly string[] = [];

interface Props {
  controls: Pick<ListControlsState, 'filters' | 'setFilters'>;
  /** The column the chips filter by; one without options draws nothing. */
  field: ListField | undefined;
  testID: string;
}

/** A column's values as chips, any number of them on: the same filter its sheet holds, one tap away. */
export function EnumChips({ controls, field, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (field?.type !== 'enum') return null;
  const { filters, setFilters } = controls;
  const on = filters.find((item) => item.field === field.field)?.values ?? NONE;
  const set = (values: string[]) => {
    const others = filters.filter((item) => item.field !== field.field);
    setFilters(values.length > 0 ? [...others, { field: field.field, op: 'in', values }] : others);
  };
  const toggle = (value: string) =>
    set(on.includes(value) ? on.filter((item) => item !== value) : [...on, value]);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: MOBILE.gutter }}
    >
      <XStack gap="$2" alignItems="center" role="group" aria-label={field.label}>
        <Text color="$muted" fontSize="$2" aria-hidden>
          {field.label}
        </Text>
        <SelectChip
          label={t('crmWaGen.logs.showAll')}
          selected={on.length === 0}
          onPress={() => set([])}
          testID={`${testID}-ALL`}
        />
        {field.options.map((option) => (
          <SelectChip
            key={option.value}
            label={option.label}
            selected={on.includes(option.value)}
            onPress={() => toggle(option.value)}
            testID={`${testID}-${option.value}`}
          />
        ))}
      </XStack>
    </ScrollView>
  );
}
