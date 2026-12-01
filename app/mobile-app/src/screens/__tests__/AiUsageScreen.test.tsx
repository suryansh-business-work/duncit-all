import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { AiLimitNotice, MyAiUsageView } from '@duncit/utils';

import { AiLimitGate } from '@/components/ai-usage';
import { MobileMyAiUsageDocument, MobileRequestMoreAiUsageDocument } from '@/graphql/ai-usage';
import { AiUsageScreen } from '@/screens/AiUsageScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useAiLimitStore } from '@/stores/ai-limit.store';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * The member's AI usage screen and the "limit reached" dialog. What matters:
 * the figures and the reason are said, a request is sent once and reported, and
 * a failure is told rather than swallowed.
 */
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
}));
const mockNavigate = jest.fn();
const mockReady = jest.fn(() => true);
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: () => mockReady(), navigate: (name: string) => mockNavigate(name) },
}));
const mockWarn = jest.fn();
jest.mock('@duncit/logs', () => ({
  logs: {
    mobileApp: {
      warn: (...args: unknown[]) => mockWarn(...args),
      error: jest.fn(),
      info: jest.fn(),
    },
  },
}));

const request = graphqlRequest as jest.Mock;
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
  by_feature: [line('Ask Duncit chat')],
  by_app: [line('Native app')],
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

/** Answers the reads with each given usage in turn (the last one stays), and the request with `send`. */
function serve(answers: MyAiUsageView[], send: () => unknown = () => ({})) {
  let reads = 0;
  request.mockImplementation(async (doc: unknown) => {
    if (doc === MobileRequestMoreAiUsageDocument) return send();
    const answer = answers[Math.min(reads, answers.length - 1)];
    reads += 1;
    return { myAiUsage: answer };
  });
}
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const fillReason = () =>
  fireEvent.changeText(
    screen.getByLabelText('What do you need it for?'),
    'Planning my next workshop',
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockReady.mockReturnValue(true);
  useAiLimitStore.setState({ notice: null });
  useAuthStore.setState({ token: 'jwt' } as never);
});

describe('AiUsageScreen', () => {
  it('shows what is used, where it went and the way to ask for more', async () => {
    serve([usage()]);
    renderWithProviders(<AiUsageScreen />);
    expect(await screen.findByTestId('ai-usage-panel')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-usage-headline')).toHaveTextContent(
      '$1.00 of $5 used this month',
    );
    expect(screen.getByTestId('ai-usage-state')).toHaveTextContent('Within limit');
    expect(screen.getByText('Ask Duncit chat')).toBeOnTheScreen();
    expect(screen.queryByText('On which device')).toBeNull();
    expect(screen.queryByTestId('ai-usage-subscription')).toBeNull();
  });

  it('says why AI is stopped, shows a waiting request and the past ones', async () => {
    const pending = {
      id: 'r1',
      requested_usd: 10,
      reason: 'Planning',
      status: 'PENDING' as const,
      granted_usd: null,
      decision_note: '',
      created_at: '2026-12-01T00:00:00Z',
    };
    serve([
      usage({
        can_use: false,
        stopped_by: 'CHANNEL',
        stopped_name: 'Native app',
        by_feature: [],
        subscription_calls: 2,
        pending_request: pending,
        requests: [
          pending,
          { ...pending, id: 'r0', status: 'REJECTED', decision_note: 'Use less' },
        ],
      }),
    ]);
    renderWithProviders(<AiUsageScreen />);
    expect(await screen.findByTestId('ai-usage-message')).toHaveTextContent(
      /Native app is used up/,
    );
    expect(screen.getByTestId('ai-usage-pending')).toHaveTextContent(/\$10 is waiting/);
    expect(screen.queryByTestId('ai-usage-request')).toBeNull();
    expect(screen.getByTestId('ai-usage-subscription')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-usage-empty')).toBeOnTheScreen();
    expect(screen.getByText('Use less')).toBeOnTheScreen();
  });

  it('sends a request, says so and reads the usage again', async () => {
    serve([usage()]);
    renderWithProviders(<AiUsageScreen />);
    fireEvent.press(await screen.findByTestId('ai-usage-request'));
    fillReason();
    fireEvent.press(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-sent')).toBeOnTheScreen();
    expect(callsTo(MobileRequestMoreAiUsageDocument)[0][1]).toEqual({
      input: { amount_usd: 5, reason: 'Planning my next workshop' },
    });
    await waitFor(() => expect(callsTo(MobileMyAiUsageDocument)).toHaveLength(2));
    fireEvent.press(screen.getByTestId('ai-request-done'));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).toBeNull());
  });

  it('shows why a request failed, and lets go of it', async () => {
    let failure: unknown = new Error('You already have a request waiting for an answer');
    serve([usage()], () => {
      throw failure;
    });
    renderWithProviders(<AiUsageScreen />);
    fireEvent.press(await screen.findByTestId('ai-usage-request'));
    fillReason();
    fireEvent.press(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent(
      /already have a request/,
    );
    failure = 'odd';
    fireEvent.press(screen.getByTestId('ai-request-send'));
    expect(await screen.findByText('Your request could not be sent.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-request-cancel'));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).toBeNull());
  });

  it('refuses a short reason and sends nothing', async () => {
    serve([usage()]);
    renderWithProviders(<AiUsageScreen />);
    fireEvent.press(await screen.findByTestId('ai-usage-request'));
    fireEvent.press(screen.getByTestId('ai-request-send'));
    expect(await screen.findByText('Use at least 10 characters.')).toBeOnTheScreen();
    expect(callsTo(MobileRequestMoreAiUsageDocument)).toHaveLength(0);
  });

  it('says when it could not be loaded, logs it, and tries again', async () => {
    request.mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<AiUsageScreen />);
    expect(await screen.findByTestId('ai-usage-error')).toBeOnTheScreen();
    expect(mockWarn).toHaveBeenCalledWith('ai-usage', 'load', { error: expect.any(Error) });
    serve([usage({ limit_usd: null, state: 'UNLIMITED' })]);
    fireEvent.press(screen.getByTestId('ai-usage-retry'));
    expect(await screen.findByTestId('ai-usage-headline')).toHaveTextContent(
      '$1.00 used this month',
    );
  });
});

describe('AiLimitGate', () => {
  it('stays closed with nothing to say, and for a signed-out reader', () => {
    const { rerender } = renderWithProviders(<AiLimitGate />);
    expect(screen.queryByTestId('ai-limit-dialog')).toBeNull();
    act(() => {
      useAuthStore.setState({ token: null } as never);
      useAiLimitStore.setState({ notice });
    });
    rerender(<AiLimitGate />);
    expect(screen.queryByTestId('ai-limit-dialog')).toBeNull();
  });

  it('says what ran out and opens the AI usage screen', async () => {
    useAiLimitStore.setState({ notice });
    renderWithProviders(<AiLimitGate />);
    expect(screen.getByText('Your AI usage limit is reached')).toBeOnTheScreen();
    expect(screen.getByText('$5.00 of $5 used')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-limit-usage'));
    expect(mockNavigate).toHaveBeenCalledWith('AiUsage');
    await waitFor(() => expect(screen.queryByTestId('ai-limit-dialog')).toBeNull());
  });

  it('closes without moving while navigation is not ready', async () => {
    mockReady.mockReturnValue(false);
    useAiLimitStore.setState({ notice });
    renderWithProviders(<AiLimitGate />);
    fireEvent.press(screen.getByTestId('ai-limit-usage'));
    expect(mockNavigate).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('ai-limit-dialog')).toBeNull());
  });

  it('takes the request right there, with a way back', async () => {
    serve([usage()]);
    useAiLimitStore.setState({ notice });
    renderWithProviders(<AiLimitGate />);
    fireEvent.press(screen.getByTestId('ai-limit-request'));
    expect(screen.getByText('Request more AI usage')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-request-cancel'));
    expect(screen.getByText('Your AI usage limit is reached')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-limit-request'));
    fillReason();
    fireEvent.press(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-sent')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-limit-done'));
    await waitFor(() => expect(screen.queryByTestId('ai-limit-dialog')).toBeNull());
  });
});
