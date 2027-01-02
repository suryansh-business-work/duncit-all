import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { BLANK_MARKER, markerSchema, type MarkerValues } from './marker.types';

interface Props {
  busy: boolean;
  /** Answers whether it was kept. */
  onSubmit: (label: string) => Promise<boolean>;
}

/** Marks a chapter at this moment of the recording. */
export default function MarkerFormBody({ busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => markerSchema({ required: t('simulator.recording.markerRequired'), tooLong: t('simulator.recording.markerLong') }), [t]);
  const { control, handleSubmit, reset } = useForm<MarkerValues>({ resolver: zodResolver(schema), defaultValues: BLANK_MARKER });
  const submit = async ({ label }: MarkerValues) => {
    if (await onSubmit(label)) reset(BLANK_MARKER);
  };
  return (
    <Stack component="form" noValidate direction="row" spacing={1} sx={{ flex: 1, alignItems: 'flex-start' }} onSubmit={handleSubmit(submit)} aria-label={t('simulator.recording.markerForm')}>
      <RhfTextField control={control} name="label" size="small" label={t('simulator.recording.marker')} hint={t('simulator.recording.markerHint')} autoComplete="off" />
      <DuncitButton type="submit" variant="outlined" disabled={busy}>
        {t('simulator.recording.mark')}
      </DuncitButton>
    </Stack>
  );
}
