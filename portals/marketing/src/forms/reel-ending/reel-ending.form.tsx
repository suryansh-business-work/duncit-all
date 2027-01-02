import { useCallback, useMemo } from 'react';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { LOGO_ANIMATION_LABEL, optionsOf } from '../../pages/reels/editor/labels';
import { RhfSelectField, useLiveForm } from '../reel-live';
import { buildReelEndingSchema, endingToForm, formToEnding, type ReelEndingFormProps, type ReelEndingFormValues } from './reel-ending.types';

/** The closing card, applied to the reel as it is changed. */
export default function ReelEndingForm({ card, pictures, onChange }: Readonly<ReelEndingFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildReelEndingSchema(t), [t]);
  const values = useMemo(() => endingToForm(card), [card]);
  const apply = useCallback((next: ReelEndingFormValues) => onChange(formToEnding(next)), [onChange]);
  const { control } = useLiveForm(schema, values, apply);
  const logos = useMemo(() => [{ value: '', label: t('marketing.videoGen.ending.noLogo') }, ...pictures], [pictures, t]);

  return (
    <Stack spacing={1.5} component="form" noValidate onSubmit={(event) => event.preventDefault()} data-testid="reel-ending-form">
      <RhfTextField control={control} name="headline" label={t('marketing.videoGen.ending.headline')} size="small" slotProps={{ htmlInput: { 'data-testid': 'reel-ending-headline' } }} />
      <RhfTextField control={control} name="button_label" label={t('marketing.videoGen.ending.button')} hint={t('marketing.videoGen.ending.buttonHint')} size="small" />
      <RhfTextField control={control} name="link_text" label={t('marketing.videoGen.ending.link')} hint={t('marketing.videoGen.ending.linkHint')} size="small" />
      <RhfTextField control={control} name="seconds" label={t('marketing.videoGen.ending.seconds')} hint={t('marketing.videoGen.ending.secondsHint')} type="number" size="small" slotProps={{ htmlInput: { step: 0.5, 'data-testid': 'reel-ending-seconds' } }} />
      <RhfTextField control={control} name="background" label={t('marketing.videoGen.ending.background')} hint={t('marketing.videoGen.ending.backgroundHint')} size="small" slotProps={{ htmlInput: { maxLength: 7 } }} />
      <RhfTextField control={control} name="color" label={t('marketing.videoGen.ending.color')} hint={t('marketing.videoGen.ending.colorHint')} size="small" slotProps={{ htmlInput: { maxLength: 7 } }} />
      <RhfSelectField control={control} name="logo_asset_id" label={t('marketing.videoGen.ending.logo')} options={logos} />
      <RhfSelectField control={control} name="logo_animation" label={t('marketing.videoGen.ending.logoAnimation')} options={optionsOf(LOGO_ANIMATION_LABEL, t)} />
    </Stack>
  );
}
