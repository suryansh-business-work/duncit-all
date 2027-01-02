import { useMemo } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import type { VenueFeedbackCategory } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { VENUE_FEEDBACK_LIMITS } from '@duncit/utils';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../../components/PinnedBottomBar';
import RhfCheckbox from '../../../forms/components/RhfCheckbox';
import RhfTextField from '../../../forms/components/RhfTextField';
import { useTranslation } from '../../../i18n/useTranslation';
import FeedbackStars from './FeedbackStars';
import FeedbackTags from './FeedbackTags';
import { makeVenueFeedbackSchema, type VenueFeedbackFormProps, type VenueFeedbackFormValues } from './venue-feedback.types';
import { RISE_CHILDREN_SX } from '../../../components/motion/riseChildren';

type CategoryStars = VenueFeedbackFormValues['categories'];

/** A cleared category is left out, so it is sent as "not rated" rather than as 0 stars. */
function withCategory(current: CategoryStars, category: VenueFeedbackCategory, stars: number): CategoryStars {
  const next = { ...current };
  if (stars > 0) next[category] = stars;
  else delete next[category];
  return next;
}

/**
 * Duncit feedback on one visit (React Hook Form + Zod): the overall stars are
 * the only thing asked for; the details, a few words, quick notes and the
 * follow-up consent (unticked unless the guest ticks it) are optional.
 */
export default function VenueFeedbackForm({
  defaultValues,
  categories,
  editing,
  submitting,
  error,
  onDismissError,
  onSubmit,
}: Readonly<VenueFeedbackFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueFeedbackSchema(t), [t]);
  const { control, handleSubmit } = useForm<VenueFeedbackFormValues, unknown, VenueFeedbackFormValues>({
    defaultValues,
    resolver: zodResolver(schema) as unknown as Resolver<VenueFeedbackFormValues, unknown, VenueFeedbackFormValues>,
    mode: 'onSubmit',
  });

  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} spacing={2.5} sx={{ pb: PINNED_BAR_ROOM, ...RISE_CHILDREN_SX }} data-testid="venue-feedback-form">
      {editing && (
        <Alert severity="info" data-testid="venue-feedback-editing">
          {t('venueFeedback.form.editing')}
        </Alert>
      )}
      <Controller
        control={control}
        name="overall"
        render={({ field, fieldState }) => (
          <FeedbackStars
            id="venue-feedback-overall"
            size="large"
            label={t('venueFeedback.form.overall')}
            value={field.value}
            onChange={field.onChange}
            disabled={submitting}
            error={fieldState.error?.message}
          />
        )}
      />
      {categories.length > 0 && (
        <Controller
          control={control}
          name="categories"
          render={({ field }) => (
            <Stack spacing={1.5} data-testid="venue-feedback-categories">
              <Typography component="h2" variant="body2" sx={{ color: 'text.secondary' }}>
                {t('venueFeedback.form.categories')}
              </Typography>
              {categories.map((category) => (
                <FeedbackStars
                  key={category}
                  id={`venue-feedback-category-${category}`}
                  label={t(`venueFeedback.categories.${category}`)}
                  value={field.value[category] ?? 0}
                  onChange={(stars) => field.onChange(withCategory(field.value, category, stars))}
                  disabled={submitting}
                />
              ))}
            </Stack>
          )}
        />
      )}
      <RhfTextField
        control={control}
        name="comment"
        label={t('venueFeedback.form.comment')}
        hint={t('venueFeedback.form.commentHint')}
        multiline
        minRows={3}
        size="small"
        disabled={submitting}
        slotProps={{ htmlInput: { maxLength: VENUE_FEEDBACK_LIMITS.commentMax } }}
      />
      <Controller
        control={control}
        name="tags"
        render={({ field }) => <FeedbackTags value={field.value} onChange={field.onChange} disabled={submitting} />}
      />
      <RhfCheckbox control={control} name="followUpConsent" label={t('venueFeedback.form.followUp')} data-testid="venue-feedback-follow-up" />
      {/* Pinned to the foot of the page, and still inside the form it submits. */}
      <PinnedBottomBar testId="venue-feedback-send-bar">
        <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
          {error && (
            <Alert severity="error" onClose={onDismissError} data-testid="venue-feedback-error">
              {error}
            </Alert>
          )}
          <DuncitButton type="submit" variant="contained" fullWidth loading={submitting} disabled={submitting} data-testid="venue-feedback-submit">
            {t(editing ? 'venueFeedback.form.update' : 'venueFeedback.form.submit')}
          </DuncitButton>
        </Stack>
      </PinnedBottomBar>
    </Stack>
  );
}
