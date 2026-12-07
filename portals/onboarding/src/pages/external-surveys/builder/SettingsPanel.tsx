import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { Paper, Stack, Typography } from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import ImageDropField from '../../../components/image-drop-field/ImageDropField';
import { AUDIENCES, MODES, audienceLabel, modeLabel, optionsOf } from '../labels';
import { IMAGE_FOLDER, SURVEY_LIMITS, type ExternalSurveyFormValues } from './external-survey.types';

const K = 'externalSurveys.builder';

/** The survey as a whole: what it is called, who it is for, how it is taken, its cover and when it stops. */
export default function SettingsPanel() {
  const { t } = useTranslation();
  const { control } = useFormContext<ExternalSurveyFormValues>();
  const mode = useWatch({ control, name: 'mode' });

  return (
    <Paper variant="outlined" sx={{ p: 2 }} component="section" aria-labelledby="survey-settings-heading">
      <Stack spacing={2}>
        <Typography id="survey-settings-heading" variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
          {t(`${K}.settingsTitle`)}
        </Typography>
        <RhfTextField
          control={control}
          name="title"
          label={t('shell.common.title')}
          required
          slotProps={{ htmlInput: { 'data-testid': 'survey-title', maxLength: SURVEY_LIMITS.title } }}
        />
        <RhfTextField
          control={control}
          name="description"
          label={t('shell.common.description')}
          hint={t(`${K}.descriptionHint`)}
          multiline
          minRows={3}
          slotProps={{ htmlInput: { 'data-testid': 'survey-description', maxLength: SURVEY_LIMITS.description } }}
        />
        <RhfSelect control={control} name="audience" label={t(`${K}.audience`)} hint={t(`${K}.audienceHint`)} options={optionsOf(AUDIENCES, audienceLabel, t)} slotProps={{ htmlInput: { 'data-testid': 'survey-audience' } }} />
        <RhfSelect control={control} name="mode" label={t(`${K}.mode`)} hint={t(`externalSurveys.common.modeHint.${mode}`)} options={optionsOf(MODES, modeLabel, t)} slotProps={{ htmlInput: { 'data-testid': 'survey-mode' } }} />
        <Controller
          control={control}
          name="cover_image_url"
          render={({ field }) => <ImageDropField value={field.value} onChange={field.onChange} label={t(`${K}.cover`)} folder={IMAGE_FOLDER} testId="survey-cover" />}
        />
        <RhfSwitch control={control} name="show_progress" label={t(`${K}.showProgress`)} hint={t(`${K}.showProgressHint`)} />
        <Controller
          control={control}
          name="close_at"
          render={({ field, fieldState }) => (
            <DateTimePicker
              label={t(`${K}.closeAt`)}
              value={field.value}
              onChange={(date) => field.onChange(date && !Number.isNaN(date.getTime()) ? date : null)}
              disablePast
              slotProps={{
                field: { clearable: true },
                textField: { fullWidth: true, onBlur: field.onBlur, error: !!fieldState.error, helperText: fieldState.error?.message ?? t(`${K}.closeAtHint`) },
              }}
            />
          )}
        />
        <RhfTextField
          control={control}
          name="response_limit"
          label={t(`${K}.responseLimit`)}
          hint={t(`${K}.responseLimitHint`)}
          type="number"
          slotProps={{ htmlInput: { 'data-testid': 'survey-response-limit', min: 1 } }}
        />
      </Stack>
    </Paper>
  );
}
