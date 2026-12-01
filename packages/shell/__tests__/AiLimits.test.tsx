/**
 * AI usage limits in the console shell: the link that notices a stopped call,
 * the one dialog that explains it, and the profile page's AI usage tab.
 */
import { ApolloClient, ApolloLink, InMemoryCache, Observable, gql } from '@apollo/client';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForAiLimit, raiseAiLimit, type AiLimitNotice, type MyAiUsageView } from '@duncit/utils';

const { apollo } = vi.hoisted(() => ({ apollo: { useQuery: vi.fn(), useMutation: vi.fn() } }));
vi.mock('@apollo/client/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client/react')>()), ...apollo }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso}` }),
}));

const { aiLimitLink } = await import('../src/ai-limits/aiLimitLink');
const { AiLimitHost, AI_USAGE_TAB_PATH } = await import('../src/ai-limits/AiLimitHost');
const { MY_AI_USAGE, REQUEST_MORE_AI_USAGE } = await import('@duncit/user-context');
const { AiUsageTab } = await import('../src/chrome/ProfilePage/ai-usage/AiUsageTab');

const notice: AiLimitNotice = { scope: 'USER', reason: 'USD', limit_usd: 5, limit_tokens: null, used_usd: 5, used_tokens: 0, resets_at: '2027-01-01', message: '' };
const usage: MyAiUsageView = {
  enabled: true, period: 'MONTH', resets_at: '2027-01-01', limit_usd: 5, limit_tokens: null, bonus_usd: 0, used_usd: 1, used_tokens: 10, calls: 1, percent: 20, state: 'OK',
  can_use: true, stopped_by: null, stopped_name: '', by_feature: [], by_app: [], by_device: [], subscription_calls: 0, pending_request: null, requests: [],
};

const send = vi.fn();

beforeEach(() => {
  send.mockReset().mockResolvedValue({ data: {} });
  apollo.useMutation.mockReset().mockReturnValue([send]);
  apollo.useQuery.mockReset();
});

describe('aiLimitLink', () => {
  const ask = async (result: object) => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.from([
        aiLimitLink,
        new ApolloLink(() => new Observable((observer) => {
          observer.next(result as never);
          observer.complete();
        })),
      ]),
    });
    return client.query({ query: gql`query Ping { ping }`, fetchPolicy: 'network-only', errorPolicy: 'all' });
  };

  it('raises the event for a call a limit stopped, and hands the answer on', async () => {
    const heard = vi.fn();
    const stop = listenForAiLimit(heard);
    const answer = await ask({ data: { ping: 'ok' }, extensions: { ai_limit: { scope: 'USER', reason: 'USD', limit_usd: 5 } } });
    expect(answer.data).toEqual({ ping: 'ok' });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ scope: 'USER', limit_usd: 5 }));
    heard.mockClear();
    await ask({ data: { ping: 'fine' } });
    expect(heard).not.toHaveBeenCalled();
    stop();
  });
});

function Address() {
  const { pathname, search } = useLocation();
  return <p data-testid="address">{`${pathname}${search}`}</p>;
}

const host = (at = '/') =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <AiLimitHost />
      <Address />
    </MemoryRouter>,
  );

describe('AiLimitHost', () => {
  it('opens on the event, keeps the first one, and closes', async () => {
    host();
    expect(screen.queryByTestId('ai-limit-dialog')).not.toBeInTheDocument();
    act(() => raiseAiLimit(notice));
    act(() => raiseAiLimit({ ...notice, reason: 'BLOCKED' }));
    expect(screen.getByRole('dialog', { name: 'Your AI usage limit is reached' })).toBeInTheDocument();
    expect(screen.getByText('Starts again on at 2027-01-01')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('ai-limit-close'));
    await waitFor(() => expect(screen.queryByTestId('ai-limit-dialog')).not.toBeInTheDocument());
  });

  it('opens the person’s own AI usage, unless they are already on that page', async () => {
    host('/leads');
    act(() => raiseAiLimit(notice));
    await userEvent.click(screen.getByTestId('ai-limit-usage'));
    expect(screen.getByTestId('address')).toHaveTextContent(AI_USAGE_TAB_PATH);
    act(() => raiseAiLimit(notice));
    expect(screen.queryByTestId('ai-limit-usage')).not.toBeInTheDocument();
  });

  it('sends the request for more, and shows why when it fails', async () => {
    const user = userEvent.setup();
    send.mockRejectedValueOnce(new Error('You already have a request waiting for an answer'));
    host();
    act(() => raiseAiLimit(notice));
    await user.click(screen.getByTestId('ai-limit-request'));
    await user.type(screen.getByTestId('ai-request-reason'), 'Writing the December campaign');
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('You already have a request waiting for an answer');
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-sent')).toBeInTheDocument();
    expect(apollo.useMutation).toHaveBeenCalledWith(REQUEST_MORE_AI_USAGE, { refetchQueries: [{ query: MY_AI_USAGE }] });
    expect(send).toHaveBeenLastCalledWith({ variables: { input: { amount_usd: 5, reason: 'Writing the December campaign' } } });
  });
});

describe('the profile page’s AI usage tab', () => {
  it('waits for the usage, then shows it and takes a request', async () => {
    const user = userEvent.setup();
    apollo.useQuery.mockReturnValue({ data: undefined, loading: true, refetch: vi.fn() });
    const { rerender } = render(<AiUsageTab />);
    expect(screen.getByLabelText('Loading your AI usage…')).toBeInTheDocument();
    apollo.useQuery.mockReturnValue({ data: { myAiUsage: usage }, loading: false, refetch: vi.fn() });
    rerender(<AiUsageTab />);
    expect(screen.getByTestId('ai-usage-panel')).toBeInTheDocument();
    await user.click(screen.getByTestId('ai-usage-request'));
    send.mockRejectedValueOnce(new Error('No'));
    await user.type(screen.getByTestId('ai-request-reason'), 'Writing the December campaign');
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('No');
    await user.click(screen.getByTestId('ai-request-cancel'));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).not.toBeInTheDocument());
  });

  it('says when it could not be loaded, and tries again', async () => {
    const refetch = vi.fn().mockRejectedValue(new Error('offline'));
    apollo.useQuery.mockReturnValue({ data: undefined, loading: false, refetch });
    render(<AiUsageTab />);
    expect(screen.getByTestId('ai-usage-error')).toHaveTextContent('Your AI usage could not be loaded.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
