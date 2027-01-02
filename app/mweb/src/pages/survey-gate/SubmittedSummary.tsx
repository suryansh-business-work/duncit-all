import { Accordion, AccordionDetails, AccordionSummary, Box, Stack, Typography } from '@mui/material';
import ChecklistRoundedIcon from '@mui/icons-material/ChecklistRounded';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import type { ActiveSurvey } from './queries';
import type { SurveyAnswerInput } from './SurveyStepper';

interface Props {
  survey: ActiveSurvey;
  answers: SurveyAnswerInput[];
}

const answerText = (a: SurveyAnswerInput) => (a.values?.length ? a.values.join(', ') : a.value);

/**
 * Read-only recap of the just-submitted survey answers on the meeting step: one
 * folded row naming them, opening to each question and its answer. Native twin:
 * survey-onboarding/SubmittedAnswers.
 */
export default function SubmittedSummary({ survey, answers }: Readonly<Props>) {
  const { t } = useTranslation();
  const labelFor = (qid: string) => survey.questions.find((q) => q.qid === qid)?.label ?? qid;
  const items = answers.filter((a) => a.values?.length || (a.value ?? '').trim() !== '');
  if (items.length === 0) return null;

  return (
    <Accordion
      disableGutters
      variant="outlined"
      data-testid="submitted-summary"
      sx={{ ...SURFACE_SX, mb: 2, overflow: 'hidden', '&::before': { display: 'none' } }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        id="submitted-summary-header"
        aria-controls="submitted-summary-content"
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
          <ChecklistRoundedIcon color="primary" aria-hidden />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="subtitle2" component="span" sx={{ display: 'block' }}>
              {t('mweb.surveyGate.yourAnswers')}
            </Typography>
            <Typography
              variant="caption"
              noWrap
              data-testid="submitted-summary-preview"
              sx={{ display: 'block', color: 'text.secondary' }}
            >
              {items.map(answerText).join(' · ')}
            </Typography>
          </Box>
        </Stack>
      </AccordionSummary>
      <AccordionDetails id="submitted-summary-content" aria-labelledby="submitted-summary-header">
        <Stack spacing={1}>
          {items.map((a) => (
            <Stack key={a.qid} spacing={0.1}>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {labelFor(a.qid)}
              </Typography>
              <Typography variant="body2">{answerText(a)}</Typography>
            </Stack>
          ))}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
