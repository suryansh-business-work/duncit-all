import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Divider, Grid, MenuItem, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { APP_PAGE_ABOUT_MAX, APP_PAGE_TAGLINE_MAX } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { useTutorialTranslation } from '@duncit/tutorial-form';
import type { AppPageRow } from '../../queries';
import HighlightsField from './HighlightsField';
import PromoVideoField from './PromoVideoField';
import ScreenshotsField from './ScreenshotsField';
import { appPageSchema, toAppPageValues, type AppPageValues } from './app-page.types';

interface Props {
  page: AppPageRow;
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: AppPageValues) => Promise<void>;
}

/** One app's page on duncit.com/apps: the words and pictures on the left, the promo video on the right. */
export default function AppPageForm({ page, submitting, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { t: tutorialT } = useTutorialTranslation();
  const schema = useMemo(() => appPageSchema(t), [t]);
  const { control, handleSubmit, setValue, watch, formState } = useForm<AppPageValues>({
    defaultValues: toAppPageValues(page),
    resolver: zodResolver(schema),
    mode: 'onTouched',
  });
  const durationSec = watch('promo_duration_sec');

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="app-page-form">
      <Stack spacing={3}>
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Stack spacing={2}>
              <RhfTextField
                control={control}
                name="tagline"
                label={t('websiteApp.apps.page.tagline')}
                hint={t('websiteApp.apps.page.taglineHint', { vars: { max: APP_PAGE_TAGLINE_MAX } })}
                slotProps={{ htmlInput: { maxLength: APP_PAGE_TAGLINE_MAX } }}
              />
              <RhfTextField
                control={control}
                name="about"
                label={t('websiteApp.apps.page.about')}
                hint={t('websiteApp.apps.page.aboutHint', { vars: { max: APP_PAGE_ABOUT_MAX } })}
                multiline
                minRows={5}
                slotProps={{ htmlInput: { maxLength: APP_PAGE_ABOUT_MAX } }}
              />
              <Controller
                control={control}
                name="highlights"
                render={({ field }) => <HighlightsField value={field.value} error={formState.errors.highlights} onChange={field.onChange} />}
              />
              <Controller
                control={control}
                name="screenshots"
                render={({ field }) => <ScreenshotsField value={field.value} error={formState.errors.screenshots} onChange={field.onChange} />}
              />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={2}>
              <Controller
                control={control}
                name="promo_video_url"
                render={({ field, fieldState }) => (
                  <PromoVideoField
                    kind="video"
                    value={field.value}
                    durationSec={durationSec}
                    error={fieldState.error?.message ?? formState.errors.promo_duration_sec?.message}
                    onChange={(url) => {
                      field.onChange(url);
                      if (!url) setValue('promo_duration_sec', 0);
                    }}
                    onDuration={(seconds) => setValue('promo_duration_sec', seconds, { shouldValidate: true })}
                  />
                )}
              />
              <Controller
                control={control}
                name="promo_thumbnail_url"
                render={({ field, fieldState }) => <PromoVideoField kind="cover" value={field.value} error={fieldState.error?.message} onChange={field.onChange} />}
              />
              <RhfTextField control={control} name="promo_language" select label={t('websiteApp.apps.page.promoLanguageLabel')}>
                <MenuItem value="en">{tutorialT('support.tutorials.languageEnglish')}</MenuItem>
                <MenuItem value="hi">{tutorialT('support.tutorials.languageHindi')}</MenuItem>
              </RhfTextField>
            </Stack>
          </Grid>
        </Grid>
        <Divider />
        <RhfSwitch control={control} name="is_published" label={t('websiteApp.apps.page.isPublished')} hint={t('websiteApp.apps.page.isPublishedHint')} />
        <div>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={submitting} data-testid="app-page-save">
            {t('shell.common.save')}
          </DuncitButton>
        </div>
      </Stack>
    </form>
  );
}
