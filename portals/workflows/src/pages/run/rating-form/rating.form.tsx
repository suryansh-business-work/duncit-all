import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormHelperText, Rating, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildRatingSchema, type RatingFormProps, type RatingValues } from './rating.types';

/** Stars and a word about them (RHF + Zod). */
export default function RatingForm({ initialStars, busy, onSubmit }: Readonly<RatingFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildRatingSchema(t), [t]);
  const { control, handleSubmit } = useForm<RatingValues>({ defaultValues: { stars: initialStars, comment: '' }, resolver: zodResolver(schema) });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} spacing={1} data-testid="workflow-rating-form">
      <Typography id="workflow-rating-label" variant="overline">
        {t('workflows.run.rate')}
      </Typography>
      <Controller
        control={control}
        name="stars"
        render={({ field: { value, onChange }, fieldState }) => (
          <>
            <Rating name="stars" value={value || null} onChange={(_event, next) => onChange(next ?? 0)} getLabelText={(n) => t('workflows.run.rating', { vars: { n } })} aria-labelledby="workflow-rating-label" />
            {fieldState.error ? <FormHelperText error>{fieldState.error.message}</FormHelperText> : null}
          </>
        )}
      />
      <RhfTextField control={control} name="comment" size="small" label={t('workflows.run.comment')} multiline minRows={2} />
      <DuncitButton type="submit" variant="outlined" disabled={busy} sx={{ alignSelf: 'flex-start' }}>
        {t('workflows.run.sendRating')}
      </DuncitButton>
    </Stack>
  );
}
