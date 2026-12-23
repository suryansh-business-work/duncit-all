import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid, MenuItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import type { VideoRules } from '@duncit/media-picker';
import type { TutorialSettings } from '@duncit/gql-types';
import { useTutorialTranslation as useTranslation } from '../i18n';
import TutorialAppsField from './TutorialAppsField';
import TutorialAudioField from './TutorialAudioField';
import TutorialFormActions from './TutorialFormActions';
import TutorialThumbnailField from './TutorialThumbnailField';
import TutorialVideoField from './TutorialVideoField';
import {
  TUTORIAL_DESCRIPTION_MAX,
  TUTORIAL_TITLE_MAX,
  tutorialSchema,
  type TutorialFormOutput,
  type TutorialFormValues,
  type TutorialOption,
} from './tutorial.types';

export interface TutorialFormProps {
  initialValues: TutorialFormValues;
  topicOptions: TutorialOption[];
  /** The duncit.com/apps pages it can be listed under. */
  appOptions: TutorialOption[];
  /** Learnings › Settings; null in a console that cannot read them (the server still applies them). */
  settings: TutorialSettings | null;
  videoRules?: VideoRules;
  /** Where Learnings › Topics is, in a console that can add one. */
  topicsHref?: string;
  /** Where Learnings › Settings is, in a console that can change them. */
  settingsHref?: string;
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: TutorialFormOutput) => void;
  onCancel: () => void;
}

/** The video and its thumbnail on one side, the words, the filing and the app pages on the other. */
export default function TutorialForm({
  initialValues,
  topicOptions,
  appOptions,
  settings,
  videoRules,
  topicsHref,
  settingsHref,
  submitting,
  errorMessage,
  onSubmit,
  onCancel,
}: Readonly<TutorialFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => tutorialSchema(t, settings, initialValues.video_url), [t, settings, initialValues.video_url]);
  const { control, handleSubmit, setValue, watch } = useForm<TutorialFormValues, unknown, TutorialFormOutput>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as Resolver<TutorialFormValues, unknown, TutorialFormOutput>,
    mode: 'onTouched',
  });
  const durationSec = watch('duration_sec');
  const language = watch('language');

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="tutorial-form">
      <Stack spacing={2} sx={{ mt: 1 }}>
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        {topicOptions.length === 0 && (
          <Alert
            severity="warning"
            action={
              topicsHref && (
                <DuncitButton component={RouterLink} to={topicsHref} size="small" color="inherit">
                  {t('support.tutorials.addTopic')}
                </DuncitButton>
              )
            }
          >
            {t('support.tutorials.noTopicsYet')}
          </Alert>
        )}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={2}>
              <Typography variant="overline" component="h3">
                {t('support.tutorials.sectionMedia')}
              </Typography>
              <Controller
                control={control}
                name="video_url"
                render={({ field, fieldState }) => (
                  <TutorialVideoField
                    value={field.value}
                    durationSec={durationSec}
                    error={fieldState.error?.message}
                    onUploaded={(url) => {
                      field.onChange(url);
                      // The other language was made for the old recording.
                      setValue('audio_versions', []);
                    }}
                    onDuration={(seconds) => setValue('duration_sec', seconds)}
                    settings={settings}
                    videoRules={videoRules}
                    settingsHref={settingsHref}
                  />
                )}
              />
              <Controller
                control={control}
                name="audio_versions"
                render={({ field, fieldState }) => (
                  <TutorialAudioField
                    mainLanguage={language}
                    value={field.value}
                    error={fieldState.error?.message}
                    videoRules={videoRules}
                    onChange={field.onChange}
                  />
                )}
              />
              <Controller
                control={control}
                name="thumbnail_url"
                render={({ field, fieldState }) => (
                  <TutorialThumbnailField
                    value={field.value}
                    onChange={field.onChange}
                    required={settings?.require_thumbnail === true}
                    error={fieldState.error?.message}
                  />
                )}
              />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <Stack spacing={2}>
              <Typography variant="overline" component="h3">
                {t('support.tutorials.sectionDetails')}
              </Typography>
              <RhfTextField control={control} name="title" label={t('support.tutorials.fieldTitle')} required slotProps={{ htmlInput: { maxLength: TUTORIAL_TITLE_MAX } }} />
              <RhfTextField
                control={control}
                name="description"
                label={t('support.tutorials.fieldDescription')}
                required={settings?.require_description === true}
                multiline
                minRows={4}
                slotProps={{ htmlInput: { maxLength: TUTORIAL_DESCRIPTION_MAX } }}
              />
              <RhfTextField control={control} name="topic" select required label={t('support.tutorials.fieldTopic')}>
                {topicOptions.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </RhfTextField>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <RhfTextField control={control} name="language" select label={t('support.tutorials.fieldLanguage')}>
                  <MenuItem value="en">{t('support.tutorials.languageEnglish')}</MenuItem>
                  <MenuItem value="hi">{t('support.tutorials.languageHindi')}</MenuItem>
                </RhfTextField>
                <RhfTextField control={control} name="status" select label={t('support.tutorials.fieldStatus')}>
                  <MenuItem value="DRAFT">{t('support.tutorials.statusDraft')}</MenuItem>
                  <MenuItem value="PUBLISHED">{t('support.tutorials.statusPublished')}</MenuItem>
                </RhfTextField>
                <RhfTextField control={control} name="sort_order" type="number" label={t('support.tutorials.fieldOrder')} hint={t('support.tutorials.fieldOrderHint')} />
              </Stack>
              <Controller
                control={control}
                name="apps"
                render={({ field }) => <TutorialAppsField value={field.value} options={appOptions} onChange={field.onChange} />}
              />
            </Stack>
          </Grid>
        </Grid>
      </Stack>
      <TutorialFormActions submitting={submitting} onCancel={onCancel} />
    </form>
  );
}
