import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import MediaUrlsField from '../../pages/create-pod-page/create-pod/fields/MediaUrlsField';
import RhfTextField from '../components/RhfTextField';
import { useReportProblemConfig } from './useReportProblemConfig';
import { buildFeedbackSchema, feedbackDefaults, type FeedbackValues } from './feedback.types';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  loading?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: FeedbackValues) => Promise<void> | void;
}

/**
 * Report-a-problem / feedback form (RHF + Zod + MUI).
 *
 * Twin of the native FeedbackForm, and deliberately the same SHAPE: category
 * chips (not a dropdown — the two surfaces had drifted), the same prompt, the
 * same screenshot picker. All three come from `reportProblemConfig`, so Support
 * editing them in the portal changes both surfaces at once instead of either
 * needing a release.
 */
export default function FeedbackForm({ loading, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { config, loading: configLoading } = useReportProblemConfig();
  const [submitError, setSubmitError] = useState<string | null>(null);

  // The minimum length is configuration, so the resolver is rebuilt when it
  // changes rather than frozen at whatever the first render saw.
  const schema = useMemo(
    () => buildFeedbackSchema(config.message_min_length),
    [config.message_min_length]
  );
  const { control, handleSubmit, setValue, watch } = useForm<FeedbackValues, any, FeedbackValues>({
    defaultValues: feedbackDefaults,
    resolver: zodResolver(schema) as unknown as Resolver<FeedbackValues, any, FeedbackValues>,
    mode: 'onTouched',
  });

  const category = watch('category');
  // Default to the first chip the server offers, once it has answered.
  useEffect(() => {
    const first = config.categories[0];
    if (!category && first) setValue('category', first.label);
  }, [category, config.categories, setValue]);

  const submit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await onSubmit(values);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('mweb.common.somethingWentWrong'));
    }
  });

  return (
    <form noValidate onSubmit={submit}>
      <Stack spacing={1.5} sx={{ pb: PINNED_BAR_ROOM }}>
        <Controller
          control={control}
          name="category"
          render={({ field, fieldState }) => (
            <Stack spacing={0.75}>
              <Typography
                id="feedback-category-label"
                variant="caption"
                sx={{
                  color: "text.secondary",
                  fontWeight: 600
                }}>
                Category
              </Typography>
              {configLoading && config.categories.length === 0 ? (
                <CircularProgress size={18} aria-label={t('mweb.a11y.loading')} />
              ) : (
                <Stack
                  direction="row"
                  spacing={1}
                  useFlexGap
                  role="group"
                  aria-labelledby="feedback-category-label"
                  sx={{ flexWrap: 'wrap' }}
                >
                  {config.categories.map((option) => (
                    <Chip
                      key={option.key || option.label}
                      label={option.label}
                      data-testid={`feedback-cat-${option.label}`}
                      color={field.value === option.label ? 'primary' : 'default'}
                      onClick={() => field.onChange(option.label)}
                      aria-pressed={field.value === option.label}
                      sx={{ height: 36, px: 0.75 }}
                    />
                  ))}
                </Stack>
              )}
              {fieldState.error && (
                <Typography variant="caption" color="error" role="alert">
                  {fieldState.error.message}
                </Typography>
              )}
            </Stack>
          )}
        />

        <RhfTextField
          control={control}
          name="message"
          label={config.message_label}
          required
          multiline
          minRows={4}
          placeholder={t('mweb.common.describeTheProblemOrShareYour')}
          hint={config.message_hint}
          size="small"
        />

        {config.allow_media && (
          <Controller
            control={control}
            name="media_text"
            render={({ field, fieldState }) => (
              <MediaUrlsField
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
                label={t('mweb.common.screenshotsOptional')}
                required={false}
                folder="/feedback"
                maxImages={config.max_media}
                deviceOnly
                pickerTitle={t('mweb.common.addScreenshots')}
              />
            )}
          />
        )}

        {/* Pinned to the foot of the page, and still inside the form it submits. */}
        <PinnedBottomBar testId="feedback-send-bar">
          <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
            {(submitError || errorMessage) && <Alert severity="error">{submitError || errorMessage}</Alert>}
            <DuncitButton
              type="submit"
              variant="contained"
              size="large"
              disabled={loading}
              data-testid="feedback-submit"
            >
              {loading ? 'Sending…' : 'Send feedback'}
            </DuncitButton>
          </Stack>
        </PinnedBottomBar>
      </Stack>
    </form>
  );
}
