import { EXTERNAL_SURVEYS_BUNDLE, EXTERNAL_SURVEY_RECORDS_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import { externalSurveyAnswerView, externalSurveyAudienceKey, externalSurveyDurationMs, externalSurveyRespondedAt } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

/** The shipped English — what the CRM portal, the CRM app and the Admin user page print before the server's copy arrives. */
const { t } = createTranslator({
  locale: 'en-IN',
  fallback: { ...flattenCatalogue(EXTERNAL_SURVEYS_BUNDLE), ...flattenCatalogue(EXTERNAL_SURVEY_RECORDS_BUNDLE) },
});

interface AnswersMock {
  /** The questions as the API sends them: type and its answer in words ('' when skipped). */
  items: { type: string; answer: string }[];
}

interface ResponseMock {
  audience: string;
  completed_at: string | null;
  created_at: string;
  /** Seconds the person took; -1 when unknown. */
  duration_seconds: number;
}

export const externalSurveyRecordsDemos: PackageDemo[] = [
  defineDemo<AnswersMock>({
    id: 'external-survey-records-answers',
    title: 'external-survey-records — how each answer reads',
    note: 'A skipped answer reads "Not answered", YES / NO become words, a DATE comes back as a day for the screen to format; everything else is the API’s own text.',
    mock: {
      items: [
        { type: 'YES_NO', answer: 'YES' },
        { type: 'SHORT_TEXT', answer: '' },
        { type: 'MULTI_CHOICE', answer: 'Yoga, Pottery' },
        { type: 'DATE', answer: '2026-12-20' },
      ],
    },
    compute: (mock) => ({
      answers: mock.items.map((item) => {
        const view = externalSurveyAnswerView(item);
        if (view.kind === 'key') return t(view.key);
        return view.kind === 'date' ? `day ${view.day}` : view.text;
      }),
    }),
  }),
  defineDemo<ResponseMock>({
    id: 'external-survey-records-response',
    title: 'external-survey-records — the audience, date and time taken of a response',
    note: 'Set completed_at to null: the response is dated by when it began. Set duration_seconds to -1: there is no "Took" line. An audience this build does not know reads as Everyone.',
    mock: { audience: 'VENUE', completed_at: '2026-12-05T10:00:00.000Z', created_at: '2026-12-05T09:58:00.000Z', duration_seconds: 125 },
    compute: (mock) => ({
      audience: t(externalSurveyAudienceKey(mock.audience)),
      dated: externalSurveyRespondedAt(mock),
      took_ms: externalSurveyDurationMs(mock.duration_seconds),
    }),
  }),
];
