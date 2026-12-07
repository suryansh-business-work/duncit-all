import { useFormContext, useWatch } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { OPTION_TYPES } from '../labels';
import OptionsEditor from './OptionsEditor';
import { SURVEY_LIMITS, type ExternalSurveyFormValues } from './external-survey.types';

const K = 'externalSurveys.builder';
const PLACEHOLDER_TYPES = new Set(['SHORT_TEXT', 'LONG_TEXT', 'EMAIL', 'PHONE', 'NUMBER']);
const SCALE_CHOICES = Array.from({ length: SURVEY_LIMITS.ratingMax - SURVEY_LIMITS.ratingMin + 1 }, (_, i) => SURVEY_LIMITS.ratingMin + i);

/** The part of a question card that depends on its type: options, the rating scale, number bounds, a placeholder. */
export default function QuestionTypeFields({ index }: Readonly<{ index: number }>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExternalSurveyFormValues>();
  const type = useWatch({ control, name: `questions.${index}.type` });

  return (
    <Stack spacing={1.5}>
      {OPTION_TYPES.has(type) && <OptionsEditor index={index} withImages={type === 'IMAGE_CHOICE'} />}
      {type === 'RATING' && (
        <RhfSelect
          control={control}
          name={`questions.${index}.scale_max`}
          label={t(`${K}.scale`)}
          size="small"
          sx={{ maxWidth: 200 }}
          options={SCALE_CHOICES.map((n) => ({ value: String(n), label: t(`${K}.scaleStars`, { vars: { n } }) }))}
          slotProps={{ htmlInput: { 'data-testid': `scale-${index}` } }}
        />
      )}
      {type === 'NUMBER' && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <RhfTextField control={control} name={`questions.${index}.min_value`} label={t(`${K}.minValue`)} size="small" type="number" slotProps={{ htmlInput: { 'data-testid': `min-${index}` } }} />
          <RhfTextField control={control} name={`questions.${index}.max_value`} label={t(`${K}.maxValue`)} size="small" type="number" slotProps={{ htmlInput: { 'data-testid': `max-${index}` } }} />
        </Stack>
      )}
      {PLACEHOLDER_TYPES.has(type) && (
        <RhfTextField
          control={control}
          name={`questions.${index}.placeholder`}
          label={t(`${K}.placeholder`)}
          hint={t(`${K}.placeholderHint`)}
          size="small"
          slotProps={{ htmlInput: { 'data-testid': `placeholder-${index}`, maxLength: SURVEY_LIMITS.placeholder } }}
        />
      )}
    </Stack>
  );
}
