import { useId } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Chip, Divider, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import VerifiedIcon from '@mui/icons-material/Verified';
import { formatDateTime } from '@duncit/app-settings';
import { formatElapsedMs } from '@duncit/datetime';
import { useTranslation } from '@duncit/shell';
import { externalSurveyAudienceKey, externalSurveyDurationMs, externalSurveyRespondedAt } from '@duncit/utils';

import ExternalSurveyAnswers from './ExternalSurveyAnswers';
import type { ExternalSurveyRecord } from './queries';

interface Props {
  response: ExternalSurveyRecord;
  /** The newest response starts open; the rest start closed. */
  defaultExpanded: boolean;
}

/** One verified response: the survey, who it was for, when and how long it took, then every answer. */
export default function ExternalSurveyResponseCard({ response, defaultExpanded }: Readonly<Props>) {
  const { t } = useTranslation();
  const headingId = useId();
  const durationMs = externalSurveyDurationMs(response.duration_seconds);
  const facts = [
    t('externalSurveyRecords.answeredOn', { vars: { date: formatDateTime(externalSurveyRespondedAt(response)) } }),
    durationMs === null ? null : t('externalSurveyRecords.took', { vars: { time: formatElapsedMs(durationMs) } }),
    t('externalSurveyRecords.answeredCount', { vars: { answered: response.answered_count, total: response.question_count } }),
  ].filter((fact): fact is string => fact !== null);

  return (
    <Accordion defaultExpanded={defaultExpanded} variant="outlined" disableGutters data-testid={`external-survey-${response.id}`}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-labelledby={headingId}>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.5 }}>
            <Typography id={headingId} component="span" variant="subtitle2" sx={{ fontWeight: 700 }}>
              {response.survey_title}
            </Typography>
            <Chip size="small" variant="outlined" label={t(externalSurveyAudienceKey(response.audience))} />
            <Chip
              size="small"
              color={response.email_verified ? 'success' : 'default'}
              icon={response.email_verified ? <VerifiedIcon /> : undefined}
              label={t(response.email_verified ? 'externalSurveys.common.verified' : 'externalSurveys.common.notVerified')}
              data-testid={`external-survey-verified-${response.id}`}
            />
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid={`external-survey-facts-${response.id}`}>
            {facts.join(' · ')}
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails>
        {(response.name || response.email) && (
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }} data-testid={`external-survey-respondent-${response.id}`}>
            {t('externalSurveyRecords.answeredBy', { vars: { name: [response.name, response.email].filter(Boolean).join(' · ') } })}
          </Typography>
        )}
        <Divider sx={{ mb: 1.5 }} />
        <ExternalSurveyAnswers items={response.items} responseId={response.id} />
      </AccordionDetails>
    </Accordion>
  );
}
