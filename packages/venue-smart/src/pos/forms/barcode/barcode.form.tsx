import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useVenueSmartCopy } from '../../shared/copy';
import { makeBarcodeSchema, type BarcodeValues } from './barcode.types';

/**
 * One barcode: a scanner types it and presses Enter, or the cashier types it.
 * The field empties and keeps the cursor, so the next pack scans straight in.
 */
export default function BarcodeForm({ onCode }: Readonly<{ onCode: (code: string) => void }>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeBarcodeSchema(t), [t]);
  const { control, handleSubmit, resetField, setFocus } = useForm<BarcodeValues>({ resolver: zodResolver(schema), defaultValues: { code: '' } });
  const submit = ({ code }: BarcodeValues) => {
    onCode(code);
    resetField('code');
    setFocus('code');
  };
  return (
    <Stack direction="row" spacing={1} component="form" onSubmit={handleSubmit(submit)} noValidate sx={{ alignItems: 'flex-start' }} data-testid="barcode-form">
      <RhfTextField control={control} name="code" size="small" label={t('venueSmartPos.scan.label')} autoComplete="off" />
      <DuncitButton type="submit" variant="outlined" data-testid="barcode-submit">
        {t('venueSmartPos.scan.add')}
      </DuncitButton>
    </Stack>
  );
}
