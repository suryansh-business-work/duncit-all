import { Controller } from 'react-hook-form';
import { FormHelperText, Rating, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import FormDialog from '../../../components/FormDialog';
import type { ListFormProps } from '../../../components/ListEditorPage';
import RhfSelect from '../../../components/form/RhfSelect';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import type { StoreFeedback } from '../queries';
import { ADDED_SOURCE_KEYS, makeFeedbackSchema, toFeedbackValues, type FeedbackValues } from './feedback.types';

/** Copy in a review a real customer sent elsewhere, or correct one added before. */
export default function FeedbackForm({ initial, busy, onClose, onSubmit }: Readonly<ListFormProps<StoreFeedback>>) {
  const { t, form } = useSchemaForm<FeedbackValues>(makeFeedbackSchema, toFeedbackValues(initial));
  const { control, handleSubmit } = form;
  return (
    <FormDialog formId="feedback-form" title={t(initial ? 'ecommPortal.reviews.editTitle' : 'ecommPortal.reviews.add')} busy={busy} onClose={onClose} onSubmit={handleSubmit(onSubmit)}>
      <Stack spacing={1}>
        <RhfTextField control={control} name="name" label={t('ecommPortal.reviews.customerName')} hint={t('ecommPortal.reviews.customerNameHint')} required />
        <Controller
          control={control}
          name="rating"
          render={({ field, fieldState }) => (
            <Stack>
              <Typography id="feedback-rating" variant="body2">
                {t('ecommPortal.reviews.rating')}
              </Typography>
              <Rating name="rating" value={field.value || null} onChange={(_event, next) => field.onChange(next ?? 0)} aria-labelledby="feedback-rating" />
              <FormHelperText error={Boolean(fieldState.error)}>{fieldState.error?.message ?? ' '}</FormHelperText>
            </Stack>
          )}
        />
        <RhfTextField control={control} name="comment" label={t('ecommPortal.reviews.theirWords')} hint={t('ecommPortal.reviews.theirWordsHint')} multiline minRows={3} required />
        <RhfSelect control={control} name="source" label={t('ecommPortal.reviews.source')} options={ADDED_SOURCE_KEYS} hint={t('ecommPortal.reviews.sourceHint')} />
      </Stack>
    </FormDialog>
  );
}
