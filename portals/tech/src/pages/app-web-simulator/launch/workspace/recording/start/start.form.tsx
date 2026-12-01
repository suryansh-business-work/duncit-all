import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../../shared/labels';
import { ASPECT_KEY, FPS_KEY, PRESET_KEY } from '../../../../studio/options';
import { BLANK_START, startSchema, type StartValues } from './start.types';

interface Props {
  busy: boolean;
  disabled: boolean;
  onSubmit: (values: StartValues) => Promise<unknown>;
}

const FIELD = { minWidth: 130, width: 'auto' } as const;

/** The shape of the file, and the button that starts it. */
export default function StartFormBody({ busy, disabled, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => startSchema({ titleLong: t('simulator.recording.titleLong') }), [t]);
  const { control, handleSubmit } = useForm<StartValues>({ resolver: zodResolver(schema), defaultValues: BLANK_START });
  return (
    <Stack component="form" noValidate direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ alignItems: { md: 'flex-start' } }} onSubmit={handleSubmit(onSubmit)} aria-label={t('simulator.recording.formLabel')}>
      <RhfTextField control={control} name="title" size="small" label={t('simulator.recording.title')} sx={{ flex: 1 }} />
      <RhfSelect control={control} name="preset" size="small" label={t('simulator.recording.preset')} options={optionsOf(PRESET_KEY, t)} sx={FIELD} />
      <RhfSelect control={control} name="aspect" size="small" label={t('simulator.recording.aspectLabel')} options={optionsOf(ASPECT_KEY, t)} sx={FIELD} />
      <RhfSelect control={control} name="fps" size="small" label={t('simulator.recording.fps')} options={optionsOf(FPS_KEY, t)} sx={FIELD} />
      <DuncitButton type="submit" variant="contained" color="error" startIcon={<FiberManualRecordIcon />} loading={busy} disabled={disabled}>
        {t('simulator.recording.start')}
      </DuncitButton>
    </Stack>
  );
}
