import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { SHARE_LIMITS, buildVideoShareSchema, type VideoShareFormProps, type VideoShareFormValues } from './video-share.types';

/** What the watch page of a shared video says. */
export default function VideoShareForm({ open, initialValues, submitting, onClose, onSubmit }: Readonly<VideoShareFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildVideoShareSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<VideoShareFormValues, unknown, VideoShareFormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as unknown as Resolver<VideoShareFormValues, unknown, VideoShareFormValues>,
    mode: 'onChange',
  });
  const key = JSON.stringify(initialValues);
  useEffect(() => {
    if (open) reset(JSON.parse(key) as VideoShareFormValues);
  }, [open, reset, key]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="video-share-title">
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="video-share-form">
        <DialogTitle id="video-share-title">{t('marketing.videoGen.final.formTitle')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <RhfTextField
              control={control}
              name="title"
              label={t('marketing.videoGen.final.fieldTitle')}
              required
              slotProps={{ htmlInput: { 'data-testid': 'video-share-title' } }}
            />
            <RhfTextField control={control} name="description" label={t('marketing.videoGen.final.fieldDescription')} hint={t('marketing.videoGen.final.fieldDescriptionHint')} multiline minRows={2} />
            <RhfTextField control={control} name="cta_label" label={t('marketing.videoGen.brief.ctaLabel')} hint={t('marketing.videoGen.final.ctaLabelHint')} slotProps={{ htmlInput: { maxLength: SHARE_LIMITS.ctaLabel } }} />
            <RhfTextField
              control={control}
              name="cta_url"
              label={t('marketing.videoGen.brief.ctaUrl')}
              hint={t('marketing.videoGen.final.ctaUrlHint')}
              type="url"
              slotProps={{ htmlInput: { inputMode: 'url', 'data-testid': 'video-share-link' } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={submitting} disabled={!formState.isValid} data-testid="video-share-submit">
            {t('shell.common.save')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
