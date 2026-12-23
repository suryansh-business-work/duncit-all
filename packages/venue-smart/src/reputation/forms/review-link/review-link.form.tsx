import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useReputationCopy } from '../../copy';
import { REVIEW_SOURCES } from '../../reputation.rules';
import FormActions from '../FormActions';
import { makeReviewLinkSchema, REF_MAX, type ReviewLinkValues } from './review-link.types';

/** Pick where a review QR goes (and label it, if it should be counted on its own), then make it. */
export default function ReviewLinkForm({ onSubmit }: Readonly<{ onSubmit: (values: ReviewLinkValues) => Promise<void> | void }>) {
  const { t } = useReputationCopy();
  const schema = useMemo(() => makeReviewLinkSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ReviewLinkValues>({ resolver: zodResolver(schema), defaultValues: { source: 'VENUE', ref: '' } });
  const options = REVIEW_SOURCES.map((value) => ({ value, label: t(`venueReputation.links.sources.${value}`) }));
  return (
    <Stack spacing={1.5} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="review-link-form">
      <RhfSelect control={control} name="source" label={t('venueReputation.links.source')} options={options} />
      <RhfTextField control={control} name="ref" label={t('venueReputation.links.ref')} hint={t('venueReputation.links.refHint')} slotProps={{ htmlInput: { maxLength: REF_MAX } }} />
      <FormActions submitLabel={t('venueReputation.links.make')} busy={formState.isSubmitting} testId="review-link" />
    </Stack>
  );
}
