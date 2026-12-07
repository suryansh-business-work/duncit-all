import { useFormContext, useWatch } from 'react-hook-form';
import { Box, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, Typography } from '@mui/material';
import CelebrationIcon from '@mui/icons-material/Celebration';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import PreviewQuestion from './PreviewQuestion';
import type { ExternalSurveyFormValues, QuestionValues } from './external-survey.types';

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Sections are headings, not questions: only the rest are numbered. */
const numbered = (questions: QuestionValues[]) => {
  let n = 0;
  return questions.map((question) => {
    if (question.type !== 'SECTION') n += 1;
    return { question, number: n };
  });
};

/**
 * The survey as the form stands, unsaved edits included: cover, intro, every
 * question with its answer control, and the thank-you screen. The live page on
 * duncit.com asks one question at a time; here they are listed to read through.
 */
export default function PreviewDialog({ open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExternalSurveyFormValues>();
  const values = useWatch({ control });
  const questions = useWatch({ control, name: 'questions' });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" scroll="paper" aria-labelledby="survey-preview-title">
      <DialogTitle id="survey-preview-title">{t('externalSurveys.builder.preview.title')}</DialogTitle>
      <DialogContent dividers data-testid="survey-preview">
        <Stack spacing={2}>
          {values.cover_image_url && <Box component="img" src={values.cover_image_url} alt="" sx={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 2 }} />}
          <Typography variant="h5" component="p" sx={{ fontWeight: 800 }}>
            {values.title || t('externalSurveys.builder.preview.untitled')}
          </Typography>
          {values.description && <Typography sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>{values.description}</Typography>}
          {values.show_progress && <LinearProgress variant="determinate" value={0} aria-label={t('externalSurveys.builder.showProgress')} />}
          {questions.length === 0 && <Typography sx={{ color: 'text.secondary' }}>{t('externalSurveys.builder.preview.noQuestions')}</Typography>}
          {numbered(questions).map(({ question, number }, index) => (
            <PreviewQuestion key={question.qid ?? `new-${index}`} question={question} number={number} />
          ))}
          {values.mode === 'AUTH' && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="preview-auth-step">
              {t('externalSurveys.builder.preview.authStep')}
            </Typography>
          )}
          <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center', p: 3, borderRadius: 2, bgcolor: 'action.hover' }}>
            <CelebrationIcon color="primary" fontSize="large" />
            <Typography variant="h6" component="p">
              {values.thank_you_title || t('externalSurveys.builder.preview.thanksDefault')}
            </Typography>
            {values.thank_you_message && <Typography sx={{ color: 'text.secondary' }}>{values.thank_you_message}</Typography>}
            {values.cta_label && values.cta_url && (
              <DuncitButton variant="contained" component="a" href={values.cta_url} target="_blank" rel="noopener noreferrer">
                {values.cta_label}
              </DuncitButton>
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
