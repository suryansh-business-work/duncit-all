import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import type { TableFilterValue } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import type { ListField } from '@/components/list-controls/listFields';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { FilterFields } from './FilterFields';
import {
  fromListFiltersValues,
  makeListFiltersSchema,
  toListFiltersValues,
  type ListFiltersValues,
} from './list-filters.types';

interface Props {
  /** The filterable columns. */
  fields: readonly ListField[];
  filters: readonly TableFilterValue[];
  onApply: (filters: TableFilterValue[]) => void;
  testID: string;
}

/** A list's Filters sheet: one control per filterable column, then Apply or Clear all. */
export function ListFiltersForm({ fields, filters, onApply, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<ListFiltersValues>(makeListFiltersSchema(fields, t)),
    [fields, t],
  );
  const { control, handleSubmit } = useForm<ListFiltersValues>({
    defaultValues: toListFiltersValues(fields, filters),
    resolver,
    mode: 'onSubmit',
  });
  return (
    <YStack gap="$3">
      {fields.map((field, index) => (
        <FilterFields
          key={field.field}
          control={control}
          field={field}
          index={index}
          testID={`${testID}-${field.field}`}
        />
      ))}
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('shell.table.clearAll')}
          onPress={() => onApply([])}
          variant="ghost"
          testID={`${testID}-clear-all`}
        />
        <DuncitButton
          label={t('shell.table.apply')}
          onPress={handleSubmit((values) => onApply(fromListFiltersValues(fields, values)))}
          testID={`${testID}-apply`}
        />
      </XStack>
    </YStack>
  );
}
