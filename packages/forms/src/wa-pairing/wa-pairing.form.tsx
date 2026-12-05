import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import RhfTextField from '../RhfTextField';
import { makeWaPairingSchema } from '../schemas/wa-pairing';
import type { WaPairingFormProps, WaPairingFormValues } from './wa-pairing.types';

/**
 * The number of the phone to link, for a code to type on it instead of scanning the QR. One copy for
 * the CRM and Agents portals; the Duncit CRM app draws the same schema in Tamagui.
 */
export default function WaPairingForm({ t, submitting, error, hasCode, onSubmit }: Readonly<WaPairingFormProps>) {
  const schema = useMemo(() => makeWaPairingSchema(t), [t]);
  const { control, handleSubmit } = useForm<WaPairingFormValues>({ resolver: zodResolver(schema), defaultValues: { phone: '' } });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-pairing-form">
      <Stack spacing={1.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'flex-start' } }}>
          <RhfTextField
            control={control}
            name="phone"
            size="small"
            type="tel"
            required
            label={t('crmWaGen.accounts.phone')}
            hint={t('crmWaGen.accounts.phoneHint')}
          />
          <DuncitButton type="submit" variant="outlined" loading={submitting} disabled={submitting} sx={{ flexShrink: 0 }}>
            {hasCode ? t('crmWaGen.accounts.newCode') : t('crmWaGen.accounts.getCode')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
