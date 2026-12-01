import { useController, useWatch, type Control } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import { TABLE_NUMBER_OPS, TABLE_OPERATOR_KEYS, TABLE_TEXT_OPS } from '@duncit/utils';

import { ChoiceField } from '@/components/ChoiceField';
import { DateField } from '@/components/DateField';
import { DuncitButton } from '@/components/DuncitButton';
import type { ListField } from '@/components/list-controls/listFields';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListFiltersValues } from './list-filters.types';

interface Props {
  control: Control<ListFiltersValues>;
  field: ListField;
  /** The column's place among the drafts. */
  index: number;
  testID: string;
}

/** The comparison (contains, equals, at least…) and the value it compares with. */
function ComparisonFields({ control, field, index, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const numeric = field.type === 'number';
  const op = useWatch({ control, name: `drafts.${index}.op` });
  const isRange = numeric && op === 'between';
  const ops = numeric ? TABLE_NUMBER_OPS : TABLE_TEXT_OPS;
  return (
    <YStack gap="$2">
      <ChoiceField
        control={control}
        name={`drafts.${index}.op`}
        label={field.label}
        options={ops.map((value) => ({ value, label: t(TABLE_OPERATOR_KEYS[value] ?? value) }))}
        testID={`${testID}-op`}
      />
      <XStack gap="$2">
        <YStack flex={1}>
          <TextField
            control={control}
            name={`drafts.${index}.value`}
            label={
              isRange
                ? t('shell.table.rangeMin', { vars: { label: field.label } })
                : t('crmApp.listControls.valueOf', { vars: { label: field.label } })
            }
            keyboardType={numeric ? 'decimal-pad' : 'default'}
            testID={`${testID}-value`}
          />
        </YStack>
        {isRange ? (
          <YStack flex={1}>
            <TextField
              control={control}
              name={`drafts.${index}.valueTo`}
              label={t('shell.table.rangeMax', { vars: { label: field.label } })}
              keyboardType="decimal-pad"
              testID={`${testID}-value-to`}
            />
          </YStack>
        ) : null}
      </XStack>
    </YStack>
  );
}

interface DateEndProps extends Props {
  end: 'from' | 'to';
  label: string;
}

/** One end of a date range: the phone's picker, and a way to clear it. */
function DateEnd({ control, index, end, label, testID }: Readonly<DateEndProps>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name: `drafts.${index}.${end}` });
  return (
    <YStack gap="$1">
      <DateField
        label={label}
        value={field.value}
        onChange={field.onChange}
        placeholder={t('shell.table.any')}
        error={fieldState.error?.message}
        testID={`${testID}-${end}`}
      />
      {field.value ? (
        <XStack justifyContent="flex-end">
          <DuncitButton
            label={t('shell.table.clearFilter')}
            accessibilityLabel={`${t('shell.table.clearFilter')} ${label}`}
            onPress={() => field.onChange(null)}
            variant="ghost"
            size="sm"
            testID={`${testID}-${end}-clear`}
          />
        </XStack>
      ) : null}
    </YStack>
  );
}

/** One column's filter: what it offers follows from what the column holds, as in the portal's popover. */
export function FilterFields(props: Readonly<Props>) {
  const { control, field, index, testID } = props;
  const { t } = useTranslation();
  if (field.type === 'enum') {
    return (
      <ChoiceField
        control={control}
        name={`drafts.${index}.selected`}
        label={field.label}
        options={[...field.options]}
        multiple
        searchLabel={t('shell.table.search')}
        testID={testID}
      />
    );
  }
  if (field.type === 'boolean') {
    return (
      <ChoiceField
        control={control}
        name={`drafts.${index}.bool`}
        label={field.label}
        noneLabel={t('shell.table.any')}
        options={[
          { value: 'true', label: t('shell.table.yes') },
          { value: 'false', label: t('shell.table.no') },
        ]}
        testID={testID}
      />
    );
  }
  if (field.type === 'date') {
    return (
      <YStack gap="$2">
        <DateEnd
          {...props}
          end="from"
          label={t('shell.table.rangeFrom', { vars: { label: field.label } })}
        />
        <DateEnd
          {...props}
          end="to"
          label={t('shell.table.rangeTo', { vars: { label: field.label } })}
        />
      </YStack>
    );
  }
  return <ComparisonFields {...props} />;
}
