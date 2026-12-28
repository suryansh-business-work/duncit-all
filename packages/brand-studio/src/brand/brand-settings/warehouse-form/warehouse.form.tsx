import { useEffect } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, FormControlLabel, Stack, Switch } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { warehouseSchema } from '@duncit/forms/schemas';
import type { WarehouseFormValues } from './warehouse.types';
import { useTranslation } from '@duncit/app-settings';

/** The rules live in @duncit/forms/schemas so the native Brand Studio checks the same way. */
export { warehouseSchema };

interface Props {
  defaultValues: WarehouseFormValues;
  busy: boolean;
  apiError?: string | null;
  onSave: (values: WarehouseFormValues) => void;
  onCancel: () => void;
}

/** Add/edit one brand warehouse. Nicknames are unique per brand — the server
 * CONFLICT error is surfaced via apiError. */
export default function WarehouseForm({ defaultValues, busy, apiError = null, onSave, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit, reset } = useForm<WarehouseFormValues, any, WarehouseFormValues>({
    resolver: zodResolver(warehouseSchema) as unknown as Resolver<WarehouseFormValues, any, WarehouseFormValues>,
    defaultValues,
    mode: 'onBlur',
  });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSave)}>
      {apiError && <Alert severity="error">{apiError}</Alert>}
      <RhfTextField
        control={control}
        name="nickname"
        label={t('partners.ecommBrandPage.warehouseName')}
        required
        hint={t('partners.warehouses.nicknameHint')}
        slotProps={{ htmlInput: { maxLength: 36 } }}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <RhfTextField control={control} name="contact_name" label={t('partners.ecommBrandPage.contactName')} required />
        <RhfTextField
          control={control}
          name="phone"
          label={t('shell.common.phone')}
          required
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
          hint={t('partners.warehouses.phoneHint')}
        />
      </Stack>
      <RhfTextField control={control} name="email" label={t('shell.common.email')} type="email" required />
      <RhfTextField
        control={control}
        name="address_line1"
        label={t('partners.common.addressLine1')}
        required
        hint={t('partners.warehouses.addressHint')}
      />
      <RhfTextField control={control} name="address_line2" label={t('partners.common.addressLine2')} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <RhfTextField control={control} name="city" label={t('partners.common.city')} required />
        <RhfTextField control={control} name="state" label={t('partners.ecommBrandPage.state')} required />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <RhfTextField
          control={control}
          name="pincode"
          label={t('partners.ecommBrandPage.pincode')}
          required
          slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }}
        />
        <RhfTextField control={control} name="country" label={t('partners.ecommBrandPage.country')} required />
      </Stack>
      <Controller
        control={control}
        name="is_default"
        render={({ field }) => (
          <FormControlLabel
            control={<Switch checked={field.value} onChange={(_, checked) => field.onChange(checked)} />}
            label={t('partners.ecommBrandPage.useAsTheDefaultWarehouseFor')}
          />
        )}
      />
      <Stack direction="row" spacing={1} sx={{
        justifyContent: "flex-end"
      }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy}>
          {busy ? 'Saving...' : 'Save pickup address'}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
