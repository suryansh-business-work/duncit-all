import { Chip, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import CountBars from '../charts/CountBars';
import { questionTypeLabel } from '../labels';
import type { InsightsData } from '../queries';

type QuestionInsight = InsightsData['questions'][number];

const K = 'externalSurveys.insights';

/** NPS: the score and the three groups it is worked out from. */
function NpsBlock({ nps }: Readonly<{ nps: NonNullable<QuestionInsight['nps']> }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <Typography variant="h5" component="p" sx={{ fontWeight: 800 }}>
        {nps.score ?? t('externalSurveys.format.notEnoughData')}
      </Typography>
      <Chip size="small" color="success" variant="outlined" label={t(`${K}.promoters`, { vars: { n: nps.promoters } })} />
      <Chip size="small" variant="outlined" label={t(`${K}.passives`, { vars: { n: nps.passives } })} />
      <Chip size="small" color="error" variant="outlined" label={t(`${K}.detractors`, { vars: { n: nps.detractors } })} />
    </Stack>
  );
}

/** How one question was answered: option counts, the average rating, NPS, or the latest written answers. */
export default function QuestionInsightCard({ question, number }: Readonly<{ question: QuestionInsight; number: number }>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 2 }} component="article" aria-labelledby={`insight-${question.qid}`} data-testid={`insight-${question.qid}`}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography id={`insight-${question.qid}`} variant="subtitle1" component="h3" sx={{ fontWeight: 600, flex: 1, minWidth: 200 }}>
            {`${number}. ${question.title}`}
          </Typography>
          <Chip size="small" label={questionTypeLabel(t, question.type)} />
          <Chip size="small" variant="outlined" label={t(`${K}.answered`, { vars: { n: question.answered } })} />
          {question.stopped_after > 0 && <Chip size="small" color="warning" variant="outlined" label={t(`${K}.stoppedAfter`, { vars: { n: question.stopped_after } })} />}
        </Stack>
        {question.options.length > 0 && (
          <CountBars
            label={question.title}
            emptyText={t(`${K}.noAnswers`)}
            items={question.options.map((option) => ({ key: option.id, label: option.label, count: option.count }))}
          />
        )}
        {question.average != null && (
          <Typography variant="body2" data-testid={`average-${question.qid}`}>
            {t(`${K}.average`, { vars: { value: question.average.toFixed(1) } })}
          </Typography>
        )}
        {question.nps && <NpsBlock nps={question.nps} />}
        {question.samples.length > 0 && (
          <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.5 }} aria-label={t(`${K}.samples`)}>
            {question.samples.map((sample, index) => (
              <Typography key={`${index}-${sample}`} component="li" variant="body2" sx={{ color: 'text.secondary' }}>
                {sample}
              </Typography>
            ))}
          </Stack>
        )}
        {question.answered === 0 && question.options.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(`${K}.noAnswers`)}
          </Typography>
        )}
      </Stack>
    </Paper>
  );
}
