import { useMemo } from 'react';
import { useFieldArray, useFormState, type Control } from 'react-hook-form';
import { FormHelperText, List, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import ProductSearch from '../../../components/ProductPicker/ProductSearch';
import ComboItemRow from './ComboItemRow';
import { MAX_COMBO_PRODUCTS, type ComboValues } from './combo.types';

/** The products of the set: search to add, then the size and how many of each. */
export default function ComboItems({ control }: Readonly<{ control: Control<ComboValues> }>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const { errors } = useFormState({ control, name: 'items' });
  const chosen = useMemo(() => new Set(fields.map((item) => item.product_id)), [fields]);
  const error = errors.items?.root?.message ?? errors.items?.message;
  return (
    <Stack spacing={2} data-testid="combo-items">
      <Typography component="h3" variant="subtitle2">
        {t('ecommPortal.combos.inTheSet', { vars: { count: fields.length, max: MAX_COMBO_PRODUCTS } })}
      </Typography>
      <ProductSearch
        chosen={chosen}
        full={fields.length >= MAX_COMBO_PRODUCTS}
        onAdd={(row) => append({ product_id: row.id, variant_id: '', needs_variant: false, qty: '1' })}
      />
      {error && <FormHelperText error>{error}</FormHelperText>}
      <List disablePadding aria-label={t('ecommPortal.picker.chosenList')}>
        {fields.map((item, index) => (
          <ComboItemRow key={item.id} control={control} index={index} productId={item.product_id} onRemove={() => remove(index)} />
        ))}
      </List>
    </Stack>
  );
}
