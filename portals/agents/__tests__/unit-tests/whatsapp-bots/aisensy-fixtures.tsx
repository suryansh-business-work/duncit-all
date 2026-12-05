import { fireEvent, screen } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import AisensyNumbersTab from '../../../src/pages/whatsapp-bots/numbers/aisensy/AisensyNumbersTab';
import { AGENTS_AISENSY_NUMBERS, AGENTS_BOT_NUMBERS } from '../../../src/pages/whatsapp-bots/queries';
import { aisensyRow, numberRow, overview, renderWith } from './harness';

/** The AiSensy numbers tab as both its test files open it: three numbers, two stored accounts. */
export const TABLE = 'agents-aisensy-numbers';
export const ROWS = [
  numberRow({ status: 'READY' }),
  numberRow({ key: 'default', label: 'Main number', phone: '', status: 'NEEDS_KEYS', bots: [] }),
  numberRow({ key: 'gone', label: 'Old number', status: 'SUSPENDED', bots: [] }),
];
export const ACCOUNTS = [aisensyRow(), aisensyRow({ key: 'default', label: 'Main number', phone: '', project_id: '', has_api_key: false, has_project_key: true, is_default: true })];

export const numbersMock = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: AGENTS_BOT_NUMBERS, variables: { provider: 'AISENSY' } },
  result: { data: overview('AISENSY', ROWS, over) },
  maxUsageCount: 20,
});
export const accountsMock: MockedResponse = { request: { query: AGENTS_AISENSY_NUMBERS }, result: { data: { aisensyNumbers: ACCOUNTS } }, maxUsageCount: 20 };
export const fail = (query: unknown, variables?: Record<string, unknown>): MockedResponse => ({
  request: { query: query as never, variables },
  result: { errors: [new GraphQLError('Nope')] },
});

export const open = (mocks: MockedResponse[] = []) => {
  renderWith(<AisensyNumbersTab />, [numbersMock({ webhook_secret_set: false }), accountsMock, ...mocks]);
  return screen.findByTestId('row-n1');
};
export const menu = (label: string, item: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${label}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};
