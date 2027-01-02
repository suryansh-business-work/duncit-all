import { useEffect, useMemo } from 'react';
import { useFieldArray, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { makeGstCategoriesSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import TaxRule from '../../../../components/TaxRule';
import SaveRow from '../SaveRow';
import CategoryRows from './CategoryRows';
import type { CategoryRatesFormProps, GstCategoriesOutput, GstCategoriesValues } from './category-rates.types';

/** The rates that differ by event category (SAC) and by shop category (HSN). */
export default function CategoryRatesForm({ values, categoryOptions, busy, errorMessage, onSubmit }: Readonly<CategoryRatesFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeGstCategoriesSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<GstCategoriesValues, unknown, GstCategoriesOutput>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<GstCategoriesValues, unknown, GstCategoriesOutput>,
    mode: 'onBlur',
  });
  const events = useFieldArray({ control, name: 'event_rates' });
  const shops = useFieldArray({ control, name: 'shop_rates' });

  useEffect(() => {
    reset(values);
  }, [values, reset]);

  const field = (key: string) => ({
    label: t(`finance.gstSetup.categories.${key}`),
    hint: t(`finance.gstSetup.categories.${key}Hint`),
  });

  return (
    <form noValidate onSubmit={handleSubmit((output) => onSubmit(output))} aria-label={t('finance.gstSetup.categories.formLabel')}>
      <Stack spacing={3} sx={{ maxWidth: 860 }}>
        <CategoryRows
          title={t('finance.gstSetup.categories.eventTitle')}
          hint={t('finance.gstSetup.categories.eventHint')}
          addLabel={t('finance.gstSetup.categories.addEvent')}
          rows={events.fields}
          onAdd={() => events.append({ category_id: '', code: '', rate: '' })}
          onRemove={events.remove}
          renderRow={(index) => (
            <>
              <RhfSelect control={control} name={`event_rates.${index}.category_id`} options={categoryOptions} {...field('category')} />
              <RhfTextField control={control} name={`event_rates.${index}.code`} {...field('sac')} />
              <RhfTextField control={control} name={`event_rates.${index}.rate`} {...field('rate')} />
            </>
          )}
        />
        <CategoryRows
          title={t('finance.gstSetup.categories.shopTitle')}
          hint={t('finance.gstSetup.categories.shopHint')}
          addLabel={t('finance.gstSetup.categories.addShop')}
          rows={shops.fields}
          onAdd={() => shops.append({ label: '', code: '', rate: '' })}
          onRemove={shops.remove}
          renderRow={(index) => (
            <>
              <RhfTextField control={control} name={`shop_rates.${index}.label`} {...field('label')} />
              <RhfTextField control={control} name={`shop_rates.${index}.code`} {...field('hsn')} />
              <RhfTextField control={control} name={`shop_rates.${index}.rate`} {...field('rate')} />
            </>
          )}
        />
        <TaxRule rule="finance.taxRules.categories.rule" />
        <SaveRow busy={busy} dirty={formState.isDirty} errorMessage={errorMessage} />
      </Stack>
    </form>
  );
}
