import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { SOCIAL_DM_AUTOMATION, UPDATE_SOCIAL_DM_AUTOMATION, type SocialDmAutomation } from '../../src/pages/direct-messages/automation/queries';

/** Direct Messages › Automation, every setting inside its bounds and the AI off. */
export const makeDmAutomation = (over: Partial<SocialDmAutomation> = {}): SocialDmAutomation => ({
  ai_reply_enabled: false,
  ai_reply_all_chats: false,
  ai_reply_new_chats: false,
  ai_reply_approval: true,
  ai_reply_delay_seconds: 30,
  ai_reply_schedule: 'ALWAYS',
  ai_reply_from: '09:00',
  ai_reply_to: '18:00',
  ai_reply_chat_cap: 10,
  ai_reply_account_cap: 200,
  ai_reply_tone: 'FRIENDLY',
  ai_reply_basis: 'HISTORY',
  ai_reply_prompt: '',
  ai_reply_language: 'AUTO',
  ai_reply_knowledge: 'Pods run on Sundays.',
  ai_reply_disclosure: 'This is Duncit’s AI assistant.',
  ai_reply_handoff_keywords: ['HUMAN', 'AGENT'],
  ai_reply_handoff_message: 'A person from our team will answer you.',
  follow_up_enabled: false,
  follow_up_hours: 4,
  auto_sentiment: true,
  auto_map_leads: true,
  auto_lead_from_hot: false,
  auto_close_days: 0,
  ...over,
});

const stored = (settings: SocialDmAutomation) => ({ __typename: 'SocialDmAutomation', ...settings });

export const dmAutomationMock = (settings: SocialDmAutomation = makeDmAutomation()): MockedResponse => ({
  request: { query: SOCIAL_DM_AUTOMATION },
  result: { data: { socialDmAutomation: stored(settings) } },
});

export const dmAutomationErrorMock = (message: string): MockedResponse => ({
  request: { query: SOCIAL_DM_AUTOMATION },
  result: { errors: [new GraphQLError(message)] },
});

/** Answers only the exact input: one field more, `__typename` say, and it is not answered. */
export const updateDmAutomationMock = (input: SocialDmAutomation): MockedResponse => ({
  request: { query: UPDATE_SOCIAL_DM_AUTOMATION, variables: { input } },
  result: { data: { updateSocialDmAutomation: stored(input) } },
});

export const updateDmAutomationErrorMock = (input: SocialDmAutomation, message: string): MockedResponse => ({
  request: { query: UPDATE_SOCIAL_DM_AUTOMATION, variables: { input } },
  result: { errors: [new GraphQLError(message)] },
});
