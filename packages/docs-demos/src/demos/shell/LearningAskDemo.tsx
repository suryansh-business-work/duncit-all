import { MockedProvider } from '@apollo/client/testing/react';
import { ConfirmProvider, NotifyProvider } from '@duncit/dialogs';
import { ASK_LEARNING_AI, CLEAR_LEARNING_AI_THREAD, LEARNING_AI_THREAD, LearningAskAi } from '@duncit/shell';
import { defineDemo } from '../../types';

export interface LearningAskMock {
  /** What every answer says: a little markdown (paragraphs, lists, bold, code) is read, nothing else. */
  answer: string;
  /** Moments of the videos the answer came from: `watched: false` is a video the person has not watched. */
  sources: { tutorial_id: string; title: string; start_sec: number; snippet: string; watched: boolean }[];
  /** Questions offered under the answer as one-tap chips. */
  follow_ups: string[];
  /** Show the chat the way a drawer does: full height, with the cursor in the box. */
  drawer: boolean;
}

export const LEARNING_ASK_MOCK: LearningAskMock = {
  answer: 'Open the lead and press **Call**. After the call, write the outcome in the notes.\n\n- Say who you are first\n- Ask when a good time to talk is',
  sources: [
    { tutorial_id: '6763a1f0c2b4e91d3a5f0a11', title: 'Making your first call', start_sec: 65, snippet: 'Open the lead and press Call.', watched: true },
    { tutorial_id: '6763a1f0c2b4e91d3a5f0a12', title: 'Writing call notes', start_sec: 12, snippet: 'After the call, write the outcome.', watched: false },
  ],
  follow_ups: ['What do I write in the notes?', 'What if the lead does not pick up?'],
  drawer: false,
};

const forever = Number.POSITIVE_INFINITY;

/** Answers the three operations the chat sends: an empty chat to start, the same answer to every question, and a clear that works. */
function mocks(mock: LearningAskMock) {
  return [
    { request: { query: LEARNING_AI_THREAD, variables: () => true }, result: { data: { learningAiThread: null } }, maxUsageCount: forever },
    {
      request: { query: ASK_LEARNING_AI, variables: () => true },
      result: {
        data: {
          askLearningAi: {
            __typename: 'LearningAiAnswer',
            answer: mock.answer,
            used_watched_only: mock.sources.every((source) => source.watched),
            thread_id: 'demo-thread',
            follow_ups: mock.follow_ups,
            sources: mock.sources.map((source) => ({ __typename: 'LearningAiSource', portal: 'crm', ...source })),
          },
        },
      },
      maxUsageCount: forever,
    },
    { request: { query: CLEAR_LEARNING_AI_THREAD, variables: () => true }, result: { data: { clearLearningAiThread: true } }, maxUsageCount: forever },
  ];
}

export const learningAskDemo = defineDemo<LearningAskMock>({
  id: 'learning-ask',
  title: 'Ask AI: questions answered from the videos, with the moment each answer came from',
  note:
    'LearningAskAi over a mocked server. Tap a starter or write a question: the answer shows its sources (a tick marks videos you have watched), follow-up chips and a copy button. Clear chat asks first. Change `sources` to see the "also uses a video you have not watched" note, or `drawer` to see the full-height form.',
  mock: LEARNING_ASK_MOCK,
  render: (mock) => (
    <MockedProvider mocks={mocks(mock)}>
      <NotifyProvider>
        <ConfirmProvider>
          <LearningAskAi onOpenSource={() => undefined} variant={mock.drawer ? 'drawer' : 'panel'} />
        </ConfirmProvider>
      </NotifyProvider>
    </MockedProvider>
  ),
});
