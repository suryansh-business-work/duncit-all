import { Box } from '@mui/material';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { ASK_BOTS, ASK_BOT_CHAT, AskBotPanel } from '@duncit/shell';
import { MY_AI_SWITCHED_OFF } from '@duncit/user-context';
import { defineDemo } from '../../types';

export interface AskBotPanelMock {
  is_available: boolean;
  unavailable_reason: 'NOT_CONFIGURED' | 'DISABLED' | null;
  answer: string;
  followups: string[];
}

export const ASK_BOT_PANEL_MOCK: AskBotPanelMock = {
  is_available: true,
  unavailable_reason: null,
  answer: 'Ask about **seating capacity**, the hours they are free, and whether they serve food. Those three decide which pods fit.',
  followups: ['What commission do venues pay?', 'How long does venue onboarding take?'],
};

const mocksFor = (mock: AskBotPanelMock): MockedResponse[] => [
  {
    request: { query: ASK_BOTS },
    result: {
      data: {
        askBots: [
          { __typename: 'AskBot', key: 'onboarding', icon: 'quiz', is_available: mock.is_available, unavailable_reason: mock.unavailable_reason },
        ],
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: ASK_BOT_CHAT, variables: () => true },
    result: { data: { askBotChat: { __typename: 'AskBotReply', answer: mock.answer, links: [], followups: mock.followups } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  // The composer's microphone asks whether AI is switched off for this person.
  { request: { query: MY_AI_SWITCHED_OFF }, result: { data: { myAiSwitchedOff: false } }, maxUsageCount: Number.POSITIVE_INFINITY },
];

export const askBotPanelDemo = defineDemo<AskBotPanelMock>({
  id: 'ask-bot-panel',
  title: 'The Onboarding AI sits beside the questions it answers from',
  note:
    'AskBotPanel with the Onboarding AI, as on Onboarding › Onboarding Questions. Pick a starter or type a question: every turn gets the mock answer. Set is_available to false and unavailable_reason to DISABLED or NOT_CONFIGURED to see what a switched-off bot says instead of a composer.',
  mock: ASK_BOT_PANEL_MOCK,
  render: (mock) => (
    <MockedProvider mocks={mocksFor(mock)}>
      <Box sx={{ maxWidth: 420 }}>
        <AskBotPanel botKey="onboarding" height={520} />
      </Box>
    </MockedProvider>
  ),
});
