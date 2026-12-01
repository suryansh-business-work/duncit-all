import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildReviewSchema, reviewValues, type ReviewFormProps, type ReviewValues } from './review.types';

/** Was it right, and what should it do next time (RHF + Zod). */
export default function ReviewForm({ decision, busy, onSubmit }: Readonly<ReviewFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildReviewSchema(t), [t]);
  const { control, handleSubmit } = useForm<ReviewValues>({ defaultValues: reviewValues(decision), resolver: zodResolver(schema) });
  const verdict = useWatch({ control, name: 'verdict' });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} spacing={1.5} data-testid="workflow-review-form">
      <Typography variant="overline" id="workflow-review-label">
        {t('workflows.decisions.review')}
      </Typography>
      <Controller
        control={control}
        name="verdict"
        render={({ field: { value, onChange } }) => (
          <ToggleButtonGroup exclusive size="small" value={value} onChange={(_event, next: ReviewValues['verdict'] | null) => next && onChange(next)} aria-labelledby="workflow-review-label">
            <ToggleButton value="CORRECT">
              <ThumbUpOutlinedIcon fontSize="small" sx={{ mr: 0.75 }} />
              {t('workflows.decisions.right')}
            </ToggleButton>
            <ToggleButton value="WRONG">
              <ThumbDownOutlinedIcon fontSize="small" sx={{ mr: 0.75 }} />
              {t('workflows.decisions.wrong')}
            </ToggleButton>
          </ToggleButtonGroup>
        )}
      />
      {verdict === 'WRONG' ? <RhfTextField control={control} name="better_choice" label={t('workflows.decisions.better')} multiline /> : null}
      <RhfTextField control={control} name="lesson" label={t('workflows.decisions.lesson')} hint={t('workflows.decisions.lessonHint')} multiline minRows={2} />
      <RhfSwitch control={control} name="everywhere" label={t('workflows.decisions.everywhere')} />
      <DuncitButton type="submit" variant="contained" disabled={busy} sx={{ alignSelf: 'flex-start' }}>
        {t('workflows.common.save')}
      </DuncitButton>
    </Stack>
  );
}
