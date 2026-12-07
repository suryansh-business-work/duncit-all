import { Controller, useFormContext } from 'react-hook-form';
import { MenuItem, TextField } from '@mui/material';
import type { ExternalQuestionType } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { OPTION_TYPES, QUESTION_TYPES, questionTypeLabel } from '../labels';
import { emptyOption, type ExternalSurveyFormValues } from './external-survey.types';

/**
 * Changes a question's type in place. Turning a question into a choice gives
 * it the two blank options a choice needs, unless it already has some.
 */
export default function QuestionTypeSelect({ index }: Readonly<{ index: number }>) {
  const { t } = useTranslation();
  const { control, getValues, setValue } = useFormContext<ExternalSurveyFormValues>();

  const change = (next: ExternalQuestionType, onChange: (value: ExternalQuestionType) => void) => {
    onChange(next);
    if (OPTION_TYPES.has(next) && getValues(`questions.${index}.options`).length === 0) {
      setValue(`questions.${index}.options`, [emptyOption(), emptyOption()]);
    }
    if (next === 'SECTION') setValue(`questions.${index}.required`, false);
  };

  return (
    <Controller
      control={control}
      name={`questions.${index}.type`}
      render={({ field }) => (
        <TextField
          select
          size="small"
          label={t('externalSurveys.builder.questionType')}
          value={field.value}
          onChange={(event) => {
            const next = QUESTION_TYPES.find((type) => type === event.target.value);
            if (next) change(next, field.onChange);
          }}
          sx={{ minWidth: 180 }}
          slotProps={{ htmlInput: { 'data-testid': `question-type-${index}` } }}
        >
          {QUESTION_TYPES.map((type) => (
            <MenuItem key={type} value={type}>
              {questionTypeLabel(t, type)}
            </MenuItem>
          ))}
        </TextField>
      )}
    />
  );
}
