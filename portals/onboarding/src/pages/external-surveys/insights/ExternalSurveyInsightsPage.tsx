import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Alert, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { createLogger, fireAndForget } from '@duncit/logs';
import SurveyPageHeader from '../SurveyPageHeader';
import DailyLineChart from '../charts/DailyLineChart';
import DaysPicker, { type Days } from '../charts/DaysPicker';
import { EXTERNAL_SURVEY_INSIGHTS } from '../queries';
import FunnelTiles from './FunnelTiles';
import QuestionInsightCard from './QuestionInsightCard';

const logger = createLogger('portal');
const K = 'externalSurveys.insights';

/** Onboarding › External Surveys › one survey's insights: its funnel, daily completions and how each question was answered. */
export default function ExternalSurveyInsightsPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams<{ id: string }>();
  const [days, setDays] = useState<Days>(30);
  const { data, loading, error, refetch } = useQuery(EXTERNAL_SURVEY_INSIGHTS, { variables: { id, days }, skip: !id, fetchPolicy: 'cache-and-network' });
  const insights = data?.externalSurveyInsights;

  return (
    <Stack spacing={2}>
      <SurveyPageHeader surveyId={id} survey={data?.externalSurvey} current="insights" />
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DaysPicker value={days} onChange={setDays} />
      </Stack>
      {loading && !insights && (
        <Stack sx={{ alignItems: 'center', py: 6 }}>
          <CircularProgress aria-label={t(`${K}.loading`)} />
        </Stack>
      )}
      {error && (
        <Alert
          severity="error"
          action={
            <DuncitButton color="inherit" size="small" onClick={() => fireAndForget(refetch(), logger, 'external-survey-insights', 'retry')}>
              {t('shell.common.retry')}
            </DuncitButton>
          }
        >
          {t(`${K}.loadFailed`)}
        </Alert>
      )}
      {insights && (
        <>
          <FunnelTiles insights={insights} />
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
              {t(`${K}.dailyTitle`)}
            </Typography>
            <DailyLineChart
              dates={insights.daily.map((d) => d.date)}
              series={[{ label: t(`${K}.completions`), data: insights.daily.map((d) => d.count), tone: 'primary' }]}
              title={t(`${K}.dailyTitle`)}
              emptyText={t(`${K}.noCompletions`)}
              testId="insights-daily"
            />
          </Paper>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t(`${K}.questionsTitle`)}
          </Typography>
          {insights.questions.length === 0 && <Typography sx={{ color: 'text.secondary' }}>{t(`${K}.noQuestions`)}</Typography>}
          {insights.questions
            .filter((q) => q.type !== 'SECTION')
            .map((question, index) => (
              <QuestionInsightCard key={question.qid} question={question} number={index + 1} />
            ))}
        </>
      )}
    </Stack>
  );
}
