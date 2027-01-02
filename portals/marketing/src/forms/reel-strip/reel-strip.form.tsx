import { useCallback, useMemo } from 'react';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { SIDE_LABEL, optionsOf } from '../../pages/reels/editor/labels';
import { RhfSelectField, useLiveForm } from '../reel-live';
import { buildReelStripSchema, formToStrip, stripToForm, type ReelStripFormProps, type ReelStripFormValues } from './reel-strip.types';

/** One name strip, applied to the reel as it is changed. */
export default function ReelStripForm({ strip, onChange }: Readonly<ReelStripFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildReelStripSchema(t), [t]);
  const values = useMemo(() => stripToForm(strip), [strip]);
  const { id } = strip;
  const apply = useCallback((next: ReelStripFormValues) => onChange(formToStrip(id, next)), [id, onChange]);
  const { control } = useLiveForm(schema, values, apply);

  return (
    <Stack spacing={1.5} component="form" noValidate onSubmit={(event) => event.preventDefault()} data-testid={`reel-strip-form-${id}`}>
      <RhfTextField control={control} name="title" label={t('marketing.videoGen.ending.stripTitle')} size="small" slotProps={{ htmlInput: { 'data-testid': `reel-strip-title-${id}` } }} />
      <RhfTextField control={control} name="subtitle" label={t('marketing.videoGen.ending.stripSubtitle')} size="small" />
      <RhfSelectField control={control} name="side" label={t('marketing.videoGen.ending.side')} options={optionsOf(SIDE_LABEL, t)} />
      <RhfTextField control={control} name="start" label={t('marketing.videoGen.ending.start')} hint={t('marketing.videoGen.ending.startHint')} type="number" size="small" slotProps={{ htmlInput: { step: 0.5, min: 0 } }} />
      <RhfTextField control={control} name="seconds" label={t('marketing.videoGen.ending.seconds')} hint={t('marketing.videoGen.ending.stripSecondsHint')} type="number" size="small" slotProps={{ htmlInput: { step: 0.5, min: 1 } }} />
    </Stack>
  );
}
