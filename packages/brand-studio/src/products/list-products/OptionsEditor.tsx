import { Autocomplete, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { Controller, useFieldArray, type Control, type Path } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import type { ProductListingValues } from './list-products.types';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  control: Control<ProductListingValues>;
}

/** Define the product's options (Size, Colour, …) and their values. A variant
 * is generated automatically for every combination (the option matrix). */
export default function OptionsEditor({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'options' });
  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2" sx={{
        fontWeight: 800
      }}>
        {t('partners.listProductsPage.optionsTitle')}
      </Typography>
      <Typography variant="caption" sx={{
        color: "text.secondary"
      }}>
        {t('partners.listProductsPage.optionsHint')}
      </Typography>
      {fields.map((field, index) => (
        <Stack key={field.id} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{
          alignItems: "flex-start"
        }}>
          <RhfTextField
            control={control}
            name={`options.${index}.name` as Path<ProductListingValues>}
            label={t('partners.listProductsPage.optionName')}
            sx={{ maxWidth: 200 }}
          />
          <Controller
            control={control}
            name={`options.${index}.values` as Path<ProductListingValues>}
            render={({ field: valuesField, fieldState }) => (
              <Autocomplete
                multiple
                freeSolo
                options={[]}
                value={valuesField.value as string[]}
                onChange={(_event, next) => valuesField.onChange(next)}
                sx={{ flex: 1, minWidth: 220 }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label={t('partners.listProductsPage.values')}
                    placeholder={t('partners.listProductsPage.typeAValueEnter')}
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message ?? t('partners.listProductsPage.optionValuesHint')}
                  />
                )}
              />
            )}
          />
          <DuncitIconButton aria-label={t('partners.listProductsPage.removeOption')} color="error" onClick={() => remove(index)} sx={{ mt: 1 }}>
            <DeleteOutlineIcon />
          </DuncitIconButton>
        </Stack>
      ))}
      <DuncitButton variant="outlined" startIcon={<AddIcon />} onClick={() => append({ name: '', values: [] })} sx={{ alignSelf: 'flex-start' }}>
        {t('partners.listProductsPage.addOption')}
      </DuncitButton>
    </Stack>
  );
}
