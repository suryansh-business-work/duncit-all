import { Stack, Typography } from '@mui/material';
import { formatDay } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { externalSurveyAnswerView, type ExternalSurveyAnswerLike } from '@duncit/utils';

import type { ExternalSurveyRecordItem } from './queries';

/** One answer in words: a translated yes / no / skipped, a day in the admin date format, or the API's text. */
function useAnswerText() {
  const { t } = useTranslation();
  return (item: ExternalSurveyAnswerLike) => {
    const view = externalSurveyAnswerView(item);
    if (view.kind === 'key') return t(view.key);
    if (view.kind === 'date') return formatDay(view.day) || view.day;
    return view.text;
  };
}

/** Each question of a response above its answer, in survey order. */
export default function ExternalSurveyAnswers({ items, responseId }: Readonly<{ items: ExternalSurveyRecordItem[]; responseId: string }>) {
  const { t } = useTranslation();
  const answerText = useAnswerText();
  if (items.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('externalSurveyRecords.noQuestions')}
      </Typography>
    );
  }
  return (
    <Stack component="dl" spacing={1.25} sx={{ m: 0 }} data-testid={`external-survey-answers-${responseId}`}>
      {items.map((item) => {
        const skipped = !item.answer.trim();
        return (
          <Stack key={item.qid} direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.25, sm: 2 }}>
            <Typography
              component="dt"
              variant="caption"
              sx={{ color: 'text.secondary', fontWeight: 700, width: { sm: 260 }, flexShrink: 0 }}
            >
              {item.title}
            </Typography>
            <Typography
              component="dd"
              variant="body2"
              sx={{ m: 0, whiteSpace: 'pre-wrap', color: skipped ? 'text.secondary' : 'text.primary', fontStyle: skipped ? 'italic' : 'normal' }}
              data-testid={`external-survey-answer-${item.qid}`}
            >
              {answerText(item)}
            </Typography>
          </Stack>
        );
      })}
    </Stack>
  );
}
