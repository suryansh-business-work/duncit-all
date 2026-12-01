import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { ASPECT_LABEL, PLATFORM_LABEL } from '../../pages/video-generation/copy';
import { optionsOf } from '../../pages/reels/editor/labels';
import { RhfSelectField } from '../reel-live';
import { BRIEF_LIMITS, buildVideoBriefSchema, videoBriefInitialValues, type VideoBriefFormProps, type VideoBriefFormValues } from './video-brief.types';

/** The "New video" dialog, and the same dialog reopened to change a brief. */
export default function VideoBriefForm({ open, initialValues, submitting, onClose, onSubmit }: Readonly<VideoBriefFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildVideoBriefSchema(t), [t]);
  const start = initialValues ?? videoBriefInitialValues;
  const { control, handleSubmit, reset, formState } = useForm<VideoBriefFormValues, unknown, VideoBriefFormValues>({
    defaultValues: start,
    resolver: zodResolver(schema) as unknown as Resolver<VideoBriefFormValues, unknown, VideoBriefFormValues>,
    mode: 'onChange',
  });
  // Keyed on the values, so a parent's re-render does not wipe what is being typed.
  const key = JSON.stringify(start);
  useEffect(() => {
    if (open) reset(JSON.parse(key) as VideoBriefFormValues);
  }, [open, reset, key]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="video-brief-title">
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="video-brief-form">
        <DialogTitle id="video-brief-title">{initialValues ? t('marketing.videoGen.brief.editTitle') : t('marketing.videoGen.brief.createTitle')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <RhfTextField control={control} name="name" label={t('marketing.videoGen.brief.name')} required slotProps={{ htmlInput: { 'data-testid': 'video-brief-name' } }} />
            <RhfTextField
              control={control}
              name="idea"
              label={t('marketing.videoGen.brief.idea')}
              hint={t('marketing.videoGen.brief.ideaHint')}
              multiline
              minRows={3}
              required
              slotProps={{ htmlInput: { 'data-testid': 'video-brief-idea' } }}
            />
            <RhfTextField
              control={control}
              name="audience"
              label={t('marketing.videoGen.brief.audience')}
              hint={t('marketing.videoGen.brief.audienceHint')}
              slotProps={{ htmlInput: { maxLength: BRIEF_LIMITS.audience } }}
            />
            <RhfSelectField control={control} name="platform" label={t('marketing.videoGen.brief.platform')} options={optionsOf(PLATFORM_LABEL, t)} />
            <RhfSelectField control={control} name="aspect" label={t('marketing.videoGen.brief.aspect')} options={optionsOf(ASPECT_LABEL, t)} />
            <RhfTextField
              control={control}
              name="length_s"
              label={t('marketing.videoGen.brief.length')}
              type="number"
              slotProps={{ htmlInput: { min: BRIEF_LIMITS.minLength, max: BRIEF_LIMITS.maxLength, 'data-testid': 'video-brief-length' } }}
            />
            <RhfTextField control={control} name="tone" label={t('marketing.videoGen.brief.tone')} slotProps={{ htmlInput: { maxLength: BRIEF_LIMITS.tone } }} />
            <RhfTextField control={control} name="cta_label" label={t('marketing.videoGen.brief.ctaLabel')} slotProps={{ htmlInput: { maxLength: BRIEF_LIMITS.ctaLabel } }} />
            <RhfTextField
              control={control}
              name="cta_url"
              label={t('marketing.videoGen.brief.ctaUrl')}
              hint={t('marketing.videoGen.brief.ctaUrlHint')}
              type="url"
              slotProps={{ htmlInput: { inputMode: 'url', 'data-testid': 'video-brief-link' } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={submitting} disabled={!formState.isValid} data-testid="video-brief-submit">
            {initialValues ? t('shell.common.save') : t('marketing.videoGen.brief.create')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
