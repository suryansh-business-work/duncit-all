import '@testing-library/jest-dom/vitest';
import { ApolloClient, ApolloLink, InMemoryCache, Observable, gql } from '@apollo/client';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForAiLimit, raiseAiLimit, type AiLimitNotice, type MyAiUsageView } from '@duncit/utils';

/**
 * AI usage on mWeb: the member's own page, the "limit reached" dialog and the
 * link that notices a stopped call. The panel and the form are @duncit/forms'
 * and proven there; what matters here is the wiring.
 */
const { apollo } = vi.hoisted(() => ({ apollo: { useQuery: vi.fn(), useMutation: vi.fn() } }));
vi.mock('@apollo/client/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client/react')>()), ...apollo }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso}` }),
}));

const { default: AiUsagePage } = await import('..');
const { default: AiLimitHost } = await import('../../../components/AiLimitHost');
const { aiLimitLink } = await import('../../../utils/aiLimitLink');
const { MY_AI_USAGE, REQUEST_MORE_AI_USAGE } = await import('@duncit/user-context');

const usage: MyAiUsageView = {
  enabled: true,
  period: 'MONTH',
  resets_at: '2027-01-01',
  limit_usd: 5,
  limit_tokens: null,
  bonus_usd: 0,
  used_usd: 1,
  used_tokens: 10,
  calls: 1,
  percent: 20,
  state: 'OK',
  can_use: true,
  stopped_by: null,
  stopped_name: '',
  by_feature: [],
  by_app: [],
  by_device: [],
  subscription_calls: 0,
  pending_request: null,
  requests: [],
};
const notice: AiLimitNotice = { scope: 'USER', reason: 'USD', limit_usd: 5, limit_tokens: null, used_usd: 5, used_tokens: 0, resets_at: '2027-01-01', message: '' };
const send = vi.fn();

function Address() {
  return <p data-testid="address">{useLocation().pathname}</p>;
}

const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

beforeEach(() => {
  send.mockReset().mockResolvedValue({ data: {} });
  apollo.useMutation.mockReset().mockReturnValue([send]);
  apollo.useQuery.mockReset();
});

describe('AiUsagePage', () => {
  it('waits for the usage, then shows it and takes a request', async () => {
    apollo.useQuery.mockReturnValue({ data: undefined, loading: true, refetch: vi.fn() });
    const { rerender } = render(<AiUsagePage />);
    expect(screen.getByLabelText('Loading your AI usage…')).toBeInTheDocument();
    apollo.useQuery.mockReturnValue({ data: { myAiUsage: usage }, loading: false, refetch: vi.fn() });
    rerender(<AiUsagePage />);
    fireEvent.click(screen.getByTestId('ai-usage-request'));
    send.mockRejectedValueOnce(new Error('You already have a request waiting for an answer'));
    type('ai-request-reason', 'Planning my next workshop');
    fireEvent.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('You already have a request waiting for an answer');
    fireEvent.click(screen.getByTestId('ai-request-cancel'));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).not.toBeInTheDocument());
  });

  it('says when it could not be loaded, and tries again', () => {
    const refetch = vi.fn().mockRejectedValue(new Error('offline'));
    apollo.useQuery.mockReturnValue({ data: undefined, loading: false, refetch });
    render(<AiUsagePage />);
    expect(screen.getByTestId('ai-usage-error')).toHaveTextContent('Your AI usage could not be loaded.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('AiLimitHost', () => {
  const host = (at = '/') =>
    render(
      <MemoryRouter initialEntries={[at]}>
        <AiLimitHost />
        <Address />
      </MemoryRouter>,
    );

  it('opens on the event, keeps the first one, sends the request and closes', async () => {
    host();
    expect(screen.queryByTestId('ai-limit-dialog')).not.toBeInTheDocument();
    act(() => raiseAiLimit(notice));
    act(() => raiseAiLimit({ ...notice, reason: 'BLOCKED' }));
    expect(screen.getByRole('dialog', { name: 'Your AI usage limit is reached' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ai-limit-request'));
    send.mockRejectedValueOnce(new Error('No'));
    type('ai-request-reason', 'Planning my next workshop');
    fireEvent.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('No');
    fireEvent.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-sent')).toBeInTheDocument();
    expect(apollo.useMutation).toHaveBeenCalledWith(REQUEST_MORE_AI_USAGE, { refetchQueries: [{ query: MY_AI_USAGE }] });
    expect(send).toHaveBeenLastCalledWith({ variables: { input: { amount_usd: 5, reason: 'Planning my next workshop' } } });
    fireEvent.click(screen.getByTestId('ai-limit-close'));
    await waitFor(() => expect(screen.queryByTestId('ai-limit-dialog')).not.toBeInTheDocument());
  });

  it('opens the member’s AI usage page, unless they are on it', () => {
    host('/menu');
    act(() => raiseAiLimit(notice));
    fireEvent.click(screen.getByTestId('ai-limit-usage'));
    expect(screen.getByTestId('address')).toHaveTextContent('/account/ai-usage');
    act(() => raiseAiLimit(notice));
    expect(screen.queryByTestId('ai-limit-usage')).not.toBeInTheDocument();
  });
});

describe('aiLimitLink', () => {
  it('raises the event for a call a limit stopped', async () => {
    const heard = vi.fn();
    const stop = listenForAiLimit(heard);
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.from([
        aiLimitLink,
        new ApolloLink(
          () =>
            new Observable((observer) => {
              observer.next({ data: { ping: 'ok' }, extensions: { ai_limit: { scope: 'CHANNEL', reason: 'USD', limit_usd: 5 } } } as never);
              observer.complete();
            }),
        ),
      ]),
    });
    await client.query({ query: gql`query Ping { ping }` });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ scope: 'CHANNEL' }));
    stop();
  });
});
