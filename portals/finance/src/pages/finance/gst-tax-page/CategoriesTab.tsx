import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import CategoryRatesForm, { type GstCategoriesOutput } from './category-rates-form';
import { useSaveGstSetup } from './useSaveGstSetup';
import { GST_EVENT_CATEGORIES, type GstEventCategoriesData, type GstSetupRow } from './queries';

export default function CategoriesTab({ setup }: Readonly<{ setup: GstSetupRow }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery<GstEventCategoriesData>(GST_EVENT_CATEGORIES);
  const { busy, errorMessage, submit } = useSaveGstSetup();

  // The stored rows come first as options too, so a saved category is named even
  // while the list is loading or after it was switched to a sub-category.
  const options = useMemo(() => {
    const named = new Map(setup.event_rates.map((row) => [row.category_id, row.label]));
    for (const category of data?.categories ?? []) {
      if (category.level !== 'SUB') named.set(category.id, category.name);
    }
    return [...named].map(([value, label]) => ({ value, label }));
  }, [data, setup]);
  const values = useMemo(
    () => ({
      event_rates: setup.event_rates.map(({ category_id, code, rate }) => ({ category_id, code, rate: String(rate) })),
      shop_rates: setup.shop_rates.map(({ label, code, rate }) => ({ label, code, rate: String(rate) })),
    }),
    [setup]
  );
  // An event row is stored with its category's name, so the list reads without the id.
  const labels = new Map(options.map((o) => [o.value, o.label]));
  const save = (output: GstCategoriesOutput) =>
    submit({
      event_rates: output.event_rates.map((row) => ({ ...row, label: String(labels.get(row.category_id)) })),
      shop_rates: output.shop_rates,
    });

  return (
    <>
      {error && <Alert severity="error">{t('finance.gstSetup.categories.categoriesFailed')}</Alert>}
      <CategoryRatesForm values={values} categoryOptions={options} busy={busy} errorMessage={errorMessage} onSubmit={save} />
    </>
  );
}
