import { useFormContext } from 'react-hook-form';
import { Paper, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { SURVEY_LIMITS, type ExternalSurveyFormValues } from './external-survey.types';

const K = 'externalSurveys.builder';

/** What people see once they finish: the thank-you words and an optional button to somewhere next. */
export default function ThankYouPanel() {
  const { t } = useTranslation();
  const { control } = useFormContext<ExternalSurveyFormValues>();
  return (
    <Paper variant="outlined" sx={{ p: 2 }} component="section" aria-labelledby="survey-thanks-heading">
      <Stack spacing={2}>
        <Typography id="survey-thanks-heading" variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
          {t(`${K}.thankYouTitle`)}
        </Typography>
        <RhfTextField
          control={control}
          name="thank_you_title"
          label={t(`${K}.thankYouHeading`)}
          hint={t(`${K}.thankYouHeadingHint`)}
          slotProps={{ htmlInput: { 'data-testid': 'survey-thanks-title', maxLength: SURVEY_LIMITS.thankYouTitle } }}
        />
        <RhfTextField
          control={control}
          name="thank_you_message"
          label={t(`${K}.thankYouMessage`)}
          multiline
          minRows={2}
          slotProps={{ htmlInput: { 'data-testid': 'survey-thanks-message', maxLength: SURVEY_LIMITS.thankYouMessage } }}
        />
        <RhfTextField
          control={control}
          name="cta_label"
          label={t(`${K}.ctaLabel`)}
          hint={t(`${K}.ctaHint`)}
          slotProps={{ htmlInput: { 'data-testid': 'survey-cta-label', maxLength: SURVEY_LIMITS.ctaLabel } }}
        />
        <RhfTextField control={control} name="cta_url" label={t(`${K}.ctaUrl`)} type="url" slotProps={{ htmlInput: { 'data-testid': 'survey-cta-url' } }} />
      </Stack>
    </Paper>
  );
}
