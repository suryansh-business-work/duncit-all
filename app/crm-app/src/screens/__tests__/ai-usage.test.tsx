import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { AiLimitNotice, MyAiUsageView } from '@duncit/utils';

import { CrmAppMyAiUsageDocument, CrmAppRequestMoreAiUsageDocument } from '@/graphql/aiUsage';
import { gqlRequest } from '@/services/graphql.client';
import { useAiLimitStore } from '@/stores/aiLimit.store';
import { renderWithTheme } from '@/test-utils';
import { AiLimitGate } from '../ai-usage/AiLimitGate';
import { AiUsageScreen } from '../ai-usage/AiUsageScreen';

/** More › AI usage and the "limit reached" dialog: the CRM portal's, on a phone. */
jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
const mockReady = jest.fn(() => true);
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: () => mockReady(), navigate: (name: string) => mockNavigate(name) },
}));

const request = gqlRequest as jest.Mock;
const line = (key: string) => ({ key, name: key, calls: 2, total_tokens: 10, cost_usd: 0.5 });
const usage = (over: Partial<MyAiUsageView> = {}): MyAiUsageView => ({
  enabled: true,
  period: 'MONTH',
  resets_at: '2027-01-01T00:00:00Z',
  limit_usd: 5,
  limit_tokens: null,
  bonus_usd: 0,
  used_usd: 1,
  used_tokens: 100,
  calls: 3,
  percent: 20,
  state: 'OK',
  can_use: true,
  stopped_by: null,
  stopped_name: '',
  by_feature: [line('CRM lead chat')],
  by_app: [line('CRM app')],
  by_device: [],
  subscription_calls: 0,
  pending_request: null,
  requests: [],
  ...over,
});
const notice: AiLimitNotice = {
  scope: 'USER',
  reason: 'USD',
  limit_usd: 5,
  limit_tokens: null,
  used_usd: 5,
  used_tokens: 0,
  resets_at: '2027-01-01T00:00:00Z',
  message: '',
};

const serve = (answer: MyAiUsageView = usage(), send: () => unknown = () => ({})) =>
  request.mockImplementation(async (doc: unknown) => {
    if (doc === CrmAppMyAiUsageDocument) return { myAiUsage: answer };
    if (doc === CrmAppRequestMoreAiUsageDocument) return send();
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const fillReason = () =>
  fireEvent.changeText(screen.getByTestId('ai-request-reason'), 'Writing lead follow-ups');

beforeEach(() => {
  jest.clearAllMocks();
  mockReady.mockReturnValue(true);
  useAiLimitStore.setState({ notice: null });
  serve();
});

describe('AiUsageScreen', () => {
  it('shows what is used, what it went on and the way to ask for more', async () => {
    renderWithTheme(<AiUsageScreen />);
    expect(await screen.findByText('$1.00 of $5 used this month')).toBeOnTheScreen();
    expect(screen.getByText('CRM lead chat')).toBeOnTheScreen();
    expect(screen.queryByText('On which device')).toBeNull();
  });

  it('says why AI is stopped, with the waiting request and the past ones', async () => {
    const pending = {
      id: 'r1',
      requested_usd: 10,
      reason: 'Follow-ups',
      status: 'PENDING' as const,
      granted_usd: null,
      decision_note: '',
      created_at: '2026-12-01T00:00:00Z',
    };
    serve(
      usage({
        can_use: false,
        stopped_by: 'USER',
        state: 'REACHED',
        percent: 100,
        by_feature: [],
        subscription_calls: 4,
        pending_request: pending,
        requests: [
          pending,
          { ...pending, id: 'r0', status: 'APPROVED', granted_usd: 5, decision_note: 'Ok' },
        ],
      }),
    );
    renderWithTheme(<AiUsageScreen />);
    expect(await screen.findByTestId('ai-usage-message')).toHaveTextContent(/used up/);
    expect(screen.getByTestId('ai-usage-pending')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-usage-subscription')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-usage-empty')).toBeOnTheScreen();
    expect(screen.getByText('Ok')).toBeOnTheScreen();
  });

  it('sends a request and reads the usage again', async () => {
    renderWithTheme(<AiUsageScreen />);
    fireEvent.press(await screen.findByTestId('ai-usage-request'));
    fillReason();
    fireEvent.press(screen.getByTestId('ai-request-dialog-submit'));
    await waitFor(() => expect(callsTo(CrmAppMyAiUsageDocument)).toHaveLength(2));
    expect(callsTo(CrmAppRequestMoreAiUsageDocument)[0][1]).toEqual({
      input: { amount_usd: 5, reason: 'Writing lead follow-ups' },
    });
    expect(screen.queryByTestId('ai-request-dialog')).toBeNull();
  });

  it('shows why a request failed, refuses a short reason, and lets go of it', async () => {
    serve(usage(), () => {
      throw new Error('You already have a request waiting for an answer');
    });
    renderWithTheme(<AiUsageScreen />);
    fireEvent.press(await screen.findByTestId('ai-usage-request'));
    fireEvent.press(screen.getByTestId('ai-request-dialog-submit'));
    expect(await screen.findByText('Use at least 10 characters.')).toBeOnTheScreen();
    fillReason();
    fireEvent.press(screen.getByTestId('ai-request-dialog-submit'));
    expect(await screen.findByTestId('ai-request-dialog-error')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-request-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).toBeNull());
  });

  it('says when it could not be loaded', async () => {
    request.mockRejectedValue(new Error('offline'));
    renderWithTheme(<AiUsageScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
  });
});

describe('AiLimitGate', () => {
  it('opens on a refusal, says what ran out and closes', () => {
    renderWithTheme(<AiLimitGate />);
    expect(screen.queryByTestId('ai-limit-dialog')).toBeNull();
    act(() => useAiLimitStore.getState().raise(null));
    act(() => useAiLimitStore.getState().raise(notice));
    act(() => useAiLimitStore.getState().raise({ ...notice, reason: 'BLOCKED' }));
    expect(screen.getByText('Your AI usage limit is reached')).toBeOnTheScreen();
    expect(screen.getByText('$5.00 of $5 used')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-limit-dialog-cancel'));
    expect(screen.queryByTestId('ai-limit-dialog')).toBeNull();
  });

  it('takes the request there and opens the AI usage screen once it is sent', async () => {
    renderWithTheme(<AiLimitGate />);
    act(() => useAiLimitStore.getState().raise(notice));
    fireEvent.press(screen.getByTestId('ai-limit-dialog-confirm'));
    fillReason();
    fireEvent.press(screen.getByTestId('ai-request-dialog-submit'));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('AiUsage'));
    expect(screen.queryByTestId('ai-request-dialog')).toBeNull();
  });

  it('can be let go of', async () => {
    renderWithTheme(<AiLimitGate />);
    act(() => useAiLimitStore.getState().raise(notice));
    fireEvent.press(screen.getByTestId('ai-limit-dialog-confirm'));
    fireEvent.press(screen.getByTestId('ai-request-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).toBeNull());
    expect(callsTo(CrmAppRequestMoreAiUsageDocument)).toHaveLength(0);
  });

  it('does not move while navigation is not ready', async () => {
    mockReady.mockReturnValue(false);
    renderWithTheme(<AiLimitGate />);
    act(() => useAiLimitStore.getState().raise(notice));
    fireEvent.press(screen.getByTestId('ai-limit-dialog-confirm'));
    fillReason();
    fireEvent.press(screen.getByTestId('ai-request-dialog-submit'));
    await waitFor(() => expect(callsTo(CrmAppRequestMoreAiUsageDocument)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).toBeNull());
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
