import { useController, useWatch, type Control } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import {
  TABLE_NUMBER_OPS,
  TABLE_OPERATOR_KEYS,
  TABLE_TEXT_OPS,
  type TableFilterOp,
} from '@duncit/utils';

import { SelectChip } from '@/components/mobile/SelectChip';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadListFilterValues } from './lead-list-filters.types';

type TextName = 'name' | 'email' | 'city' | 'extra';
type NumberName = 'score' | 'distance';

interface Props<Name extends TextName | NumberName> {
  control: Control<LeadListFilterValues>;
  name: Name;
  /** The column's name, as the portal's header words it. */
  label: string;
  testID: string;
}

/** The column's condition (contains, equals, at least…), the portal's condition dropdown as chips. */
function ConditionChips({
  control,
  name,
  label,
  ops,
  testID,
}: Readonly<Props<TextName | NumberName> & { ops: readonly TableFilterOp[] }>) {
  const { t } = useTranslation();
  const { field } = useController({ control, name: `${name}.op` });
  return (
    <XStack
      flexWrap="wrap"
      gap="$2"
      role="radiogroup"
      aria-label={`${t('shell.table.condition')}: ${label}`}
    >
      {ops.map((op) => (
        <SelectChip
          key={op}
          label={t(TABLE_OPERATOR_KEYS[op] ?? op)}
          selected={field.value === op}
          onPress={() => field.onChange(op)}
          testID={`${testID}-op-${op}`}
        />
      ))}
    </XStack>
  );
}

/** A text column's filter: what to look for, and how it must match. */
export function LeadListTextFilter({ control, name, label, testID }: Readonly<Props<TextName>>) {
  return (
    <YStack gap="$2">
      <TextField
        control={control}
        name={`${name}.value`}
        label={label}
        keyboardType={name === 'email' ? 'email-address' : 'default'}
        testID={testID}
      />
      <ConditionChips
        control={control}
        name={name}
        label={label}
        ops={TABLE_TEXT_OPS}
        testID={testID}
      />
    </YStack>
  );
}

/** A number column's filter: one value, or two for "Between"; decimals are fine. */
export function LeadListNumberFilter({
  control,
  name,
  label,
  testID,
}: Readonly<Props<NumberName>>) {
  const { t } = useTranslation();
  const range = useWatch({ control, name: `${name}.op` }) === 'between';
  return (
    <YStack gap="$2">
      <XStack gap="$2">
        <YStack flex={1}>
          <TextField
            control={control}
            name={`${name}.value`}
            label={range ? t('shell.table.rangeMin', { vars: { label } }) : label}
            keyboardType="decimal-pad"
            testID={testID}
          />
        </YStack>
        {range ? (
          <YStack flex={1}>
            <TextField
              control={control}
              name={`${name}.valueTo`}
              label={t('shell.table.rangeMax', { vars: { label } })}
              keyboardType="decimal-pad"
              testID={`${testID}-to`}
            />
          </YStack>
        ) : null}
      </XStack>
      <ConditionChips
        control={control}
        name={name}
        label={label}
        ops={TABLE_NUMBER_OPS}
        testID={testID}
      />
    </YStack>
  );
}
