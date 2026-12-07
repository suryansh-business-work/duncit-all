import { Controller, useFieldArray, useFormContext, useFormState } from 'react-hook-form';
import { Box, FormHelperText, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import ImageDropField from '../../../components/image-drop-field/ImageDropField';
import { IMAGE_FOLDER, SURVEY_LIMITS, emptyOption, type ExternalSurveyFormValues } from './external-survey.types';

interface Props {
  index: number;
  /** Picture choice: every option carries a picture. */
  withImages: boolean;
}

const K = 'externalSurveys.builder';

/** One choice question's options: add, remove, reorder, and a picture per option for picture choice. */
export default function OptionsEditor({ index, withImages }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExternalSurveyFormValues>();
  const { fields, append, remove, move } = useFieldArray({ control, name: `questions.${index}.options` });
  const { errors } = useFormState({ control, name: `questions.${index}.options` });
  const listError = errors.questions?.[index]?.options?.root?.message ?? errors.questions?.[index]?.options?.message;

  return (
    <Stack spacing={1} data-testid={`options-${index}`}>
      {fields.map((field, optionIndex) => {
        const number = optionIndex + 1;
        return (
          <Stack key={field.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            {withImages && (
              <Controller
                control={control}
                name={`questions.${index}.options.${optionIndex}.image_url`}
                render={({ field: image, fieldState }) => (
                  <Box sx={{ width: 96, flexShrink: 0 }}>
                    <ImageDropField
                      compact
                      value={image.value}
                      onChange={image.onChange}
                      label={t(`${K}.optionImage`, { vars: { n: number } })}
                      folder={IMAGE_FOLDER}
                      error={fieldState.error?.message}
                      testId={`option-image-${index}-${optionIndex}`}
                    />
                  </Box>
                )}
              />
            )}
            <RhfTextField
              control={control}
              name={`questions.${index}.options.${optionIndex}.label`}
              label={t(`${K}.optionLabel`, { vars: { n: number } })}
              size="small"
              slotProps={{ htmlInput: { 'data-testid': `option-${index}-${optionIndex}`, maxLength: SURVEY_LIMITS.optionLabel } }}
            />
            <DuncitIconButton size="small" aria-label={t(`${K}.optionUp`, { vars: { n: number } })} disabled={optionIndex === 0} onClick={() => move(optionIndex, optionIndex - 1)}>
              <ArrowUpwardIcon fontSize="small" />
            </DuncitIconButton>
            <DuncitIconButton size="small" aria-label={t(`${K}.optionDown`, { vars: { n: number } })} disabled={optionIndex === fields.length - 1} onClick={() => move(optionIndex, optionIndex + 1)}>
              <ArrowDownwardIcon fontSize="small" />
            </DuncitIconButton>
            <DuncitIconButton size="small" aria-label={t(`${K}.optionRemove`, { vars: { n: number } })} onClick={() => remove(optionIndex)} data-testid={`option-remove-${index}-${optionIndex}`}>
              <CloseIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
        );
      })}
      {listError && <FormHelperText error>{listError}</FormHelperText>}
      <DuncitButton
        size="small"
        startIcon={<AddIcon />}
        onClick={() => append(emptyOption())}
        disabled={fields.length >= SURVEY_LIMITS.options}
        sx={{ alignSelf: 'flex-start' }}
        data-testid={`option-add-${index}`}
      >
        {t(`${K}.addOption`)}
      </DuncitButton>
    </Stack>
  );
}
