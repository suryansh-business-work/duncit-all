import { useId, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, FormHelperText, Rating, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';

import { useStoreT } from '../../../i18n';
import { makeReviewSchema, type ReviewValues } from './review.types';

interface ReviewFormProps {
  title: string;
  /** A review of the store needs words; one of a product may be stars alone. */
  wordsRequired?: boolean;
  onSave: (values: ReviewValues) => Promise<unknown>;
}

/** A signed-in shopper's stars and words. It waits for the store's team, and says so once sent. */
export function ReviewForm({ title, wordsRequired = false, onSave }: Readonly<ReviewFormProps>) {
  const { t } = useStoreT();
  const ratingLabel = useId();
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const schema = useMemo(() => makeReviewSchema(t, wordsRequired), [t, wordsRequired]);
  const { control, handleSubmit, formState } = useForm<ReviewValues>({
    resolver: zodResolver(schema),
    defaultValues: { rating: 0, comment: '' },
  });

  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await onSave(values);
      setDone(true);
    } catch (err) {
      setError(parseApiError(err, t('ecommStore.reviews.failed')));
    }
  });

  if (done) return <Alert severity="success">{t('ecommStore.reviews.thanks')}</Alert>;
  return (
    <Stack component="form" spacing={1.5} onSubmit={submit} noValidate>
      <Typography variant="h4" component="h3">
        {title}
      </Typography>
      <Controller
        control={control}
        name="rating"
        render={({ field, fieldState }) => (
          <Stack>
            <Typography id={ratingLabel} variant="body2" sx={{ fontWeight: 700 }}>
              {t('ecommStore.reviews.yourRating')}
            </Typography>
            <Rating
              name="rating"
              value={field.value || null}
              onChange={(_event, value) => field.onChange(value ?? 0)}
              aria-labelledby={ratingLabel}
              size="large"
            />
            {fieldState.error ? <FormHelperText error>{fieldState.error.message}</FormHelperText> : null}
          </Stack>
        )}
      />
      <RhfTextField control={control} name="comment" multiline minRows={3} label={t(wordsRequired ? 'ecommStore.reviews.words' : 'ecommStore.reviews.comment')} />
      <Stack aria-live="assertive">{error ? <Alert severity="error">{error}</Alert> : null}</Stack>
      <DuncitButton type="submit" variant="contained" loading={formState.isSubmitting} sx={{ alignSelf: 'flex-start' }}>
        {t('ecommStore.reviews.submit')}
      </DuncitButton>
    </Stack>
  );
}
