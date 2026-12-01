/**
 * Usage & Limits — who may use how much AI, what was used and who is stopped.
 *
 * The dangerous half is the actions: switching somebody off and going back to
 * the default ask first, every change says what happened, and a failed one
 * leaves the dialog open so nothing typed is lost.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from './limits-user';
import { Route, useLocation } from 'react-router';
import { notify, notifyError, notifySuccess } from '@duncit/dialogs';
import AiLimitsOverviewPage from '../../src/pages/limits/overview';
import AiLimitPeoplePage from '../../src/pages/limits/people';
import AiLimitPlacesPage from '../../src/pages/limits/apps';
import AiUsageHistoryPage from '../../src/pages/limits/history';
import AiSubscriptionsPage from '../../src/pages/limits/subscriptions';
import AiLimitRequestsPage from '../../src/pages/limits/requests';
import AiLimitSettingsPage from '../../src/pages/limits/settings';
import UsageLines from '../../src/pages/limits/shared/UsageLines';
import { tokensText, usedText } from '../../src/pages/limits/shared/usage-text';
import * as Q from '../../src/pages/limits/queries';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo } from '../hooks-mock';
import { allowance, channel, overview, report, request, row, settings, subscriptionReport } from './limits-fixtures';

const confirm = vi.hoisted(() => vi.fn());
const client = vi.hoisted(() => ({ query: vi.fn() }));

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../hooks-mock')).hooks,
  useApolloClient: () => client,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: vi.fn(),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  useConfirm: () => confirm,
}));
vi.mock('@duncit/table', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/table')>();
  return { ...(await import('./table-mock')), clientTableFetch: actual.clientTableFetch, dateColumn: (options: object) => options, rowMenuColumn: actual.rowMenuColumn, useApolloTableFetch: actual.useApolloTableFetch };
});
// The charts draw on a canvas jsdom does not have; their wording is what matters here.
vi.mock('../../src/components/charts/TrendChart', () => ({
  default: ({ summary, format, series }: { summary: string; format: (n: number) => string; series: Array<{ data: number[] }> }) => (
    <p data-testid="trend">{`${summary} ${series[0].data.map(format).join(',')}`}</p>
  ),
}));

const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** Presses a button, waiting for it. Hidden ones count: jsdom never ends the transition of a menu that just closed. */
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name, hidden: true }));
const openMenu = async (name: string, item: string) => {
  await press(name);
  await userEvent.click(within((await screen.findAllByRole('menu')).at(-1) as HTMLElement).getByText(item));
};

beforeEach(() => {
  resetApollo();
  confirm.mockReset().mockResolvedValue(true);
  client.query.mockReset();
  for (const fn of [notify, notifyError, notifySuccess]) vi.mocked(fn).mockClear();
});

describe('Overview', () => {
  it('shows the budgets, the figures, the people and the rules', () => {
    answerQuery(Q.AI_LIMITS_OVERVIEW, { data: { aiLimitsOverview: overview() } });
    renderWithProviders(<AiLimitsOverviewPage />);
    expect(within(screen.getByTestId('ai-budget-MWEB')).getByText('$1.25 of $5')).toBeInTheDocument();
    // Background work nobody used and nobody limited has no card.
    expect(screen.queryByTestId('ai-budget-SYSTEM')).not.toBeInTheDocument();
    expect(screen.getByTestId('ai-limits-stopped')).toHaveTextContent('2');
    expect(screen.getByTestId('ai-limits-subscription')).toHaveTextContent('3 people used their own AI app · Duncit paid $0.2500');
    expect(screen.getByText('Meera Rao')).toBeInTheDocument();
    expect(screen.getByText(/Each person can use \$5 of AI per period/)).toBeInTheDocument();
    expect(screen.queryByText(/Limits are switched off/)).not.toBeInTheDocument();
  });

  it('warns when limits are off and when a model has no price, and says when nobody used AI', () => {
    answerQuery(Q.AI_LIMITS_OVERVIEW, {
      data: { aiLimitsOverview: overview({ settings: { enabled: false, period: 'DAY', started_at: '', default_user_usd: 5 }, unpriced_models: ['mystery-1'], top_people: [] }) },
    });
    renderWithProviders(<AiLimitsOverviewPage />);
    expect(screen.getByText(/Limits are switched off/)).toBeInTheDocument();
    expect(screen.getByText(/mystery-1/)).toBeInTheDocument();
    expect(screen.getByText('Nobody has used AI in this period yet.')).toBeInTheDocument();
  });

  it('names a person with no name by email, and one with neither as unknown', () => {
    answerQuery(Q.AI_LIMITS_OVERVIEW, {
      data: { aiLimitsOverview: overview({ top_people: [allowance({ id: 'a', name: '' }), allowance({ id: 'b', name: '', email: '', key: 'gone' })] }) },
    });
    renderWithProviders(<AiLimitsOverviewPage />);
    expect(screen.getByText('meera@duncit.com')).toBeInTheDocument();
    expect(screen.getByText('Unknown person')).toBeInTheDocument();
  });

  it('says when it could not load, and waits while it does', () => {
    answerQuery(Q.AI_LIMITS_OVERVIEW, { error: new Error('down') });
    const { unmount } = renderWithProviders(<AiLimitsOverviewPage />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
    unmount();
    for (const answer of [{ loading: true }, {}]) {
      answerQuery(Q.AI_LIMITS_OVERVIEW, answer);
      const view = renderWithProviders(<AiLimitsOverviewPage />);
      expect(screen.queryByTestId('ai-limits-spent')).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('changes a channel’s budget, reads the page again and survives a refresh that fails', async () => {
    const refetch = answerQuery(Q.AI_LIMITS_OVERVIEW, { data: { aiLimitsOverview: overview() }, refetch: vi.fn().mockRejectedValue(new Error('offline')) });
    renderWithProviders(<AiLimitsOverviewPage />);
    await press('Change the AI limit of MWEB');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Limit' }));
    await userEvent.click(within(screen.getByRole('listbox')).getByText('No limit'));
    await press('Save');
    await waitFor(() => expect(mutationOf(Q.SET_AI_LIMIT)).toHaveBeenCalledWith({ variables: { input: { scope: 'CHANNEL', key: 'MWEB', unlimited: true, limit_usd: null, limit_tokens: null, note: '' } } }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Saved'));
    expect(refetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('ai-limit-form')).not.toBeInTheDocument());
  });
});

function Address() {
  return <p data-testid="address">{useLocation().search}</p>;
}

describe('People', () => {
  const people = (rows = [allowance(), allowance({ id: 'USER:u2', key: 'u2', name: '', email: '', limit_usd: null, state: 'UNLIMITED', custom: true, limit_tokens: 5000 })]) => {
    client.query.mockImplementation(async ({ query }: { query: unknown }) =>
      query === Q.AI_LIMIT_PEOPLE_TABLE ? { data: { aiLimitPeopleTable: { rows, total: rows.length } } } : { data: { aiLimitAllowance: allowance({ key: 'u9', name: 'New Person' }) } }
    );
  };
  const mount = (entry = '/limits/people') =>
    renderWithProviders(<p />, {
      initialEntries: [entry],
      routes: (
        <Route
          path="/limits/people"
          element={
            <>
              <AiLimitPeoplePage />
              <Address />
            </>
          }
        />
      ),
    });

  it('lists what each person used and what can be done', async () => {
    people();
    mount();
    expect(await screen.findByText('$1.25 of $5')).toBeInTheDocument();
    expect(screen.getByText(`1,200`)).toBeInTheDocument();
    expect(screen.getByText('Unknown person')).toBeInTheDocument();
    await press('Actions for Meera Rao');
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Change limit', 'Give extra', 'Switch AI off', 'Back to default']);
    // Already on the default, so there is nothing to go back from.
    expect(within(menu).getByText('Back to default').closest('li')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.escape(menu);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    // Without a dollar ceiling there is nothing to add dollars to.
    await press('Actions for u2');
    expect(within(screen.getByRole('menu')).queryByText('Give extra')).not.toBeInTheDocument();
  });

  it('gives extra, and keeps the form open when that fails', async () => {
    people();
    mount();
    await screen.findByText('Meera Rao');
    mutationOf(Q.ADD_AI_LIMIT_EXTRA).mockRejectedValueOnce(new Error('You cannot change your own AI limit'));
    await openMenu('Actions for Meera Rao', 'Give extra');
    await press('Save');
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('You cannot change your own AI limit'));
    expect(screen.getByTestId('ai-limit-extra-form')).toBeInTheDocument();
    await press('Save');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Extra usage given'));
    expect(mutationOf(Q.ADD_AI_LIMIT_EXTRA)).toHaveBeenLastCalledWith({ variables: { scope: 'USER', key: 'u1', amount_usd: 5, note: '' } });
  });

  it('keeps the limit form open when a limit could not be saved, and closes it on cancel', async () => {
    people();
    mount();
    await screen.findByText('Meera Rao');
    mutationOf(Q.SET_AI_LIMIT).mockRejectedValueOnce(new Error('No'));
    await openMenu('Actions for Meera Rao', 'Change limit');
    await press('Save');
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('No'));
    await press('Cancel');
    await waitFor(() => expect(screen.queryByTestId('ai-limit-form')).not.toBeInTheDocument());
  });

  it('asks before switching somebody off, and not before switching them on', async () => {
    people([allowance(), allowance({ id: 'USER:u3', key: 'u3', name: 'Off Person', state: 'BLOCKED' })]);
    mount();
    await screen.findByText('Meera Rao');
    confirm.mockResolvedValueOnce(false);
    await openMenu('Actions for Meera Rao', 'Switch AI off');
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Switch AI off for Meera Rao?', destructive: true })));
    expect(mutationOf(Q.SET_AI_LIMIT_BLOCKED)).not.toHaveBeenCalled();
    await openMenu('Actions for Meera Rao', 'Switch AI off');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('AI is off for Meera Rao'));
    expect(mutationOf(Q.SET_AI_LIMIT_BLOCKED)).toHaveBeenCalledWith({ variables: { scope: 'USER', key: 'u1', blocked: true } });
    await openMenu('Actions for Off Person', 'Switch AI on');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('AI is on for Off Person'));
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('asks before going back to the default', async () => {
    people([allowance({ custom: true }), allowance({ id: 'USER:u4', key: 'u4', name: '', bonus_usd: 2 })]);
    mount();
    await screen.findByText('Meera Rao');
    confirm.mockResolvedValueOnce(false);
    await openMenu('Actions for Meera Rao', 'Back to default');
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(mutationOf(Q.RESET_AI_LIMIT)).not.toHaveBeenCalled();
    await openMenu('Actions for u4', 'Back to default');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('u4 is on the default limit'));
    expect(mutationOf(Q.RESET_AI_LIMIT)).toHaveBeenCalledWith({ variables: { scope: 'USER', key: 'u4' } });
  });

  it('names somebody with no name by their key in the questions and dialogs', async () => {
    people([allowance({ name: '', email: '' })]);
    mount();
    await screen.findByText('Unknown person');
    await openMenu('Actions for u1', 'Switch AI off');
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Switch AI off for u1?' })));
    await openMenu('Actions for u1', 'Give extra');
    expect(await screen.findByText('Give u1 extra AI usage')).toBeInTheDocument();
  });

  it('opens a person from their row or from an email’s link, and shows where they used AI', async () => {
    people();
    answerQuery(Q.AI_LIMIT_ALLOWANCE, { data: { aiLimitAllowance: allowance({ custom: true, bonus_usd: 2, note: 'campaign', updated_by_name: 'Asha Rao' }) } });
    answerQuery(Q.AI_USAGE_REPORT, { data: { aiUsageReport: report() } });
    mount();
    await userEvent.click(await screen.findByText('Meera Rao'));
    expect(screen.getByTestId('address')).toHaveTextContent('?user=u1');
    const drawer = screen.getByRole('dialog', { name: 'Meera Rao' });
    expect(within(drawer).getByText('Has a limit of their own')).toBeInTheDocument();
    expect(within(drawer).getByText('$2')).toBeInTheDocument();
    expect(within(drawer).getByText('campaign')).toBeInTheDocument();
    expect(within(drawer).getByText('Asha Rao')).toBeInTheDocument();
    expect(within(drawer).getByText('Chrome on Windows')).toBeInTheDocument();
    expect(queryOptions.get(Q.AI_USAGE_REPORT)?.variables).toEqual({ user_id: 'u1', range_days: 30 });
    await userEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent(/^$/));
  });

  it('opens on the linked person, with only what is known', async () => {
    people([]);
    answerQuery(Q.AI_LIMIT_ALLOWANCE, { data: { aiLimitAllowance: allowance({ name: '', last_used_at: null }) } });
    mount('/limits/people?user=u1');
    const drawer = await screen.findByRole('dialog', { name: 'Unknown person' });
    expect(within(drawer).getByText('On the default limit')).toBeInTheDocument();
    expect(within(drawer).queryByText('Last used')).not.toBeInTheDocument();
  });

  it('waits for the linked person, and says when they could not be loaded', async () => {
    people([]);
    answerQuery(Q.AI_LIMIT_ALLOWANCE, { loading: true });
    const first = mount('/limits/people?user=u1');
    expect(await screen.findByRole('dialog', { name: 'Unknown person' })).toBeInTheDocument();
    first.unmount();
    answerQuery(Q.AI_LIMIT_ALLOWANCE, { error: new Error('down') });
    const second = mount('/limits/people?user=u1');
    expect(await screen.findByText('Could not load this page. Try again.')).toBeInTheDocument();
    second.unmount();
    answerQuery(Q.AI_LIMIT_ALLOWANCE, {});
    mount('/limits/people?user=u1');
    expect(await screen.findByRole('dialog', { name: 'Unknown person' })).toBeInTheDocument();
  });

  it('finds somebody who has not used AI yet, to set their limit', async () => {
    people();
    answerQuery(Q.AI_LIMIT_FIND_PEOPLE, { data: { aiLimitFindPeople: [{ id: 'u9', name: 'New Person', email: 'new@duncit.com' }, { id: 'u8', name: '', email: 'only@duncit.com' }] } });
    mount();
    await userEvent.click(screen.getByTestId('ai-limit-find'));
    const box = screen.getByLabelText('Name or email');
    await userEvent.type(box, 'new');
    await waitFor(() => expect(queryOptions.get(Q.AI_LIMIT_FIND_PEOPLE)).toMatchObject({ variables: { search: 'new' }, skip: false }));
    expect(await screen.findByText('only@duncit.com')).toBeInTheDocument();
    await userEvent.click(screen.getByText('New Person · new@duncit.com'));
    expect(await screen.findByText('Change the AI limit of New Person')).toBeInTheDocument();
    expect(client.query).toHaveBeenCalledWith({ query: Q.AI_LIMIT_ALLOWANCE, variables: { scope: 'USER', key: 'u9' }, fetchPolicy: 'network-only' });
  });

  it('says when nobody matches, when the person could not be read, and lets go', async () => {
    people();
    answerQuery(Q.AI_LIMIT_FIND_PEOPLE, { data: { aiLimitFindPeople: [{ id: 'u9', name: 'New Person', email: 'new@duncit.com' }] } });
    mount();
    await userEvent.click(screen.getByTestId('ai-limit-find'));
    const box = screen.getByLabelText('Name or email');
    fireEvent.mouseDown(box);
    expect(await screen.findByText('Type two letters or more')).toBeInTheDocument();
    await userEvent.type(box, 'new');
    await userEvent.click(await screen.findByText('New Person · new@duncit.com'));
    await screen.findByText('Change the AI limit of New Person');
    await press('Cancel');
    client.query.mockRejectedValue(new Error('Not found'));
    await userEvent.click(screen.getByTestId('ai-limit-find'));
    await userEvent.type(screen.getByLabelText('Name or email'), 'new');
    await userEvent.click(await screen.findByText('New Person · new@duncit.com'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Not found'));
    // Clearing the box picks nobody.
    await userEvent.clear(screen.getByLabelText('Name or email'));
    client.query.mockResolvedValue({ data: undefined });
    await userEvent.type(screen.getByLabelText('Name or email'), 'new');
    await userEvent.click(await screen.findByText('New Person · new@duncit.com'));
    await press('Cancel');
    await waitFor(() => expect(screen.queryByLabelText('Name or email')).not.toBeInTheDocument());
  });

  it('says nobody matches what was typed', async () => {
    people();
    answerQuery(Q.AI_LIMIT_FIND_PEOPLE, { data: undefined });
    mount();
    await userEvent.click(screen.getByTestId('ai-limit-find'));
    await userEvent.type(screen.getByLabelText('Name or email'), 'zz');
    expect(await screen.findByText('Nobody matches')).toBeInTheDocument();
  });
});

describe('Apps & portals', () => {
  it('lists the channels and the apps, searchable, with the same actions', async () => {
    const refetch = answerQuery(Q.AI_LIMIT_PLACES, {
      data: { aiLimitPlaces: { channels: [channel('MWEB', { name: 'mWeb' })], apps: [channel('crm', { id: 'APP:crm', scope: 'APP', name: 'CRM', limit_usd: null, state: 'UNLIMITED', used_usd: 0.5 })] } },
      refetch: vi.fn().mockRejectedValue(new Error('offline')),
    });
    renderWithProviders(<AiLimitPlacesPage />);
    expect(await screen.findByText('CRM')).toBeInTheDocument();
    expect(screen.getByText('$0.5000')).toBeInTheDocument();
    fireEvent.change(screen.getAllByLabelText('table-search')[1], { target: { value: 'zzz' } });
    await waitFor(() => expect(screen.queryByText('CRM')).not.toBeInTheDocument());
    await openMenu('Actions for mWeb', 'Switch AI off');
    await waitFor(() => expect(mutationOf(Q.SET_AI_LIMIT_BLOCKED)).toHaveBeenCalledWith({ variables: { scope: 'CHANNEL', key: 'MWEB', blocked: true } }));
    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
  });

  it('waits, and says when it could not load', () => {
    answerQuery(Q.AI_LIMIT_PLACES, { loading: true });
    const { unmount } = renderWithProviders(<AiLimitPlacesPage />);
    expect(screen.queryByTestId('duncit-table')).not.toBeInTheDocument();
    unmount();
    answerQuery(Q.AI_LIMIT_PLACES, { error: new Error('down') });
    renderWithProviders(<AiLimitPlacesPage />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
  });
});

describe('History', () => {
  it('rolls usage up by person first, and by whatever tab is picked', async () => {
    answerQuery(Q.AI_USAGE_REPORT, { data: { aiUsageReport: report() } });
    renderWithProviders(<AiUsageHistoryPage />);
    expect(await screen.findByText('Meera Rao')).toBeInTheDocument();
    expect(screen.getByTestId('trend')).toHaveTextContent('$1.25');
    for (const [tab, name] of [['By app or portal', 'CRM'], ['By device', 'Chrome on Windows'], ['By AI feature', 'Ask Duncit chat'], ['By model', 'Not recorded']] as const) {
      await userEvent.click(screen.getByRole('tab', { name: tab }));
      expect(await screen.findByText(name)).toBeInTheDocument();
    }
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No AI usage in this range.')).toBeInTheDocument();
  });

  it('narrows to one channel and another range', async () => {
    answerQuery(Q.AI_USAGE_REPORT, { data: { aiUsageReport: report() } });
    renderWithProviders(<AiUsageHistoryPage />);
    expect(queryOptions.get(Q.AI_USAGE_REPORT)?.variables).toEqual({ range_days: 30, channel: null });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'From' }));
    await userEvent.click(within(screen.getByRole('listbox')).getByText('Native app'));
    await waitFor(() => expect(queryOptions.get(Q.AI_USAGE_REPORT)?.variables).toEqual({ range_days: 30, channel: 'NATIVE' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Range' }));
    await userEvent.click(within(screen.getByRole('listbox')).getByText('Last 7 days'));
    await waitFor(() => expect(queryOptions.get(Q.AI_USAGE_REPORT)?.variables).toEqual({ range_days: 7, channel: 'NATIVE' }));
  });

  it('waits, says when it could not load, and shows nothing for nothing', () => {
    answerQuery(Q.AI_USAGE_REPORT, { loading: true });
    const first = renderWithProviders(<AiUsageHistoryPage />);
    expect(screen.queryByTestId('trend')).not.toBeInTheDocument();
    first.unmount();
    answerQuery(Q.AI_USAGE_REPORT, { error: new Error('down') });
    const second = renderWithProviders(<AiUsageHistoryPage />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
    second.unmount();
    answerQuery(Q.AI_USAGE_REPORT, {});
    renderWithProviders(<AiUsageHistoryPage />);
    expect(screen.queryByTestId('trend')).not.toBeInTheDocument();
  });
});

describe('Own subscriptions', () => {
  it('keeps work on people’s own AI apart from Duncit’s spend, and says what it still cost', async () => {
    answerQuery(Q.AI_SUBSCRIPTION_REPORT, { data: { aiSubscriptionReport: subscriptionReport() } });
    renderWithProviders(<AiSubscriptionsPage />);
    expect(screen.getByText(/uses no Duncit tokens, and no limit applies/)).toBeInTheDocument();
    expect(screen.getByTestId('ai-subscription-cost')).toHaveTextContent('$0.2500');
    expect(await screen.findByText('Meera Rao')).toBeInTheDocument();
    expect(screen.getByText('ChatGPT')).toBeInTheDocument();
    expect(screen.getByText('Unknown person')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('table-search'), { target: { value: 'chatgpt' } });
    await waitFor(() => expect(screen.queryByText('Meera Rao')).not.toBeInTheDocument());
  });

  it('waits, says when it could not load, and shows nothing for nothing', () => {
    answerQuery(Q.AI_SUBSCRIPTION_REPORT, { loading: true });
    const first = renderWithProviders(<AiSubscriptionsPage />);
    expect(screen.queryByTestId('trend')).not.toBeInTheDocument();
    first.unmount();
    answerQuery(Q.AI_SUBSCRIPTION_REPORT, { error: new Error('down') });
    const second = renderWithProviders(<AiSubscriptionsPage />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
    second.unmount();
    answerQuery(Q.AI_SUBSCRIPTION_REPORT, {});
    renderWithProviders(<AiSubscriptionsPage />);
    expect(screen.queryByTestId('trend')).not.toBeInTheDocument();
  });
});

describe('Requests', () => {
  const requests = (rows = [request(), request({ id: 'r2', user_name: '', user_email: '', status: 'APPROVED', granted_usd: 4, decided_by_name: 'Asha Rao' })]) => {
    client.query.mockResolvedValue({ data: { aiLimitRequestsTable: { rows, total: rows.length } } });
  };

  it('offers an answer only where one is waited for', async () => {
    requests();
    renderWithProviders(<AiLimitRequestsPage />);
    expect(await screen.findByText('Meera Rao')).toBeInTheDocument();
    expect(screen.getByText('Unknown person')).toBeInTheDocument();
    expect(screen.getByText('$4')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Answer/ })).toHaveLength(1);
  });

  it('approves what was asked for and says so', async () => {
    requests();
    renderWithProviders(<AiLimitRequestsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Answer Meera Rao' }));
    expect(screen.getByText('Asked for $10. Used $5.00 of $5, from CRM.')).toBeInTheDocument();
    mutationOf(Q.DECIDE_AI_LIMIT_REQUEST).mockResolvedValueOnce({ data: { decideAiLimitRequest: { still_stopped: false } } });
    await press('Send answer');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Approved. They can use AI again.'));
    expect(mutationOf(Q.DECIDE_AI_LIMIT_REQUEST)).toHaveBeenCalledWith({ variables: { id: 'r1', input: { approve: true, amount_usd: 10, mode: 'THIS_PERIOD', note: '' } } });
    expect(client.query).toHaveBeenCalledTimes(2);
  });

  it('says when dollars were not enough, and that a shared budget is raised for everyone', async () => {
    requests([request({ scope: 'CHANNEL', key: 'MWEB', limit_usd: null, user_name: '' })]);
    renderWithProviders(<AiLimitRequestsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Answer meera@duncit.com' }));
    expect(screen.getByText(/shared budget of MWEB/)).toBeInTheDocument();
    expect(screen.getByText('Asked for $10. Used $5.00 of No limit, from CRM.')).toBeInTheDocument();
    mutationOf(Q.DECIDE_AI_LIMIT_REQUEST).mockResolvedValueOnce({ data: { decideAiLimitRequest: { still_stopped: true } } });
    await press('Send answer');
    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringContaining('AI is still stopped'), 'warning'));
  });

  it('declines with a reason', async () => {
    requests();
    renderWithProviders(<AiLimitRequestsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Answer Meera Rao' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Your answer' }));
    await userEvent.click(within(screen.getByRole('listbox')).getByText('Decline'));
    await userEvent.type(screen.getByLabelText('Note to the person'), 'Use the shared account');
    await press('Send answer');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Declined. They were told why.'));
  });

  it('keeps the answer open when it could not be sent, and closes on cancel', async () => {
    requests();
    renderWithProviders(<AiLimitRequestsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Answer Meera Rao' }));
    mutationOf(Q.DECIDE_AI_LIMIT_REQUEST).mockRejectedValueOnce(new Error('That request was already answered'));
    await press('Send answer');
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('That request was already answered'));
    await press('Cancel');
    await waitFor(() => expect(screen.queryByTestId('ai-limit-decision-form')).not.toBeInTheDocument());
  });
});

describe('Settings', () => {
  const answer = (over = {}) => answerQuery(Q.AI_LIMIT_SETTINGS, { data: { aiLimitSettings: settings(over), openAiTaskCatalogue: { tasks: [] } } });
  const change = async () => {
    const dollars = screen.getByLabelText('Dollars per person');
    await userEvent.clear(dollars);
    await userEvent.type(dollars, '7');
    await waitFor(() => expect(button('Save')).toBeEnabled());
    await press('Save');
  };

  it('saves the rules and reads them again', async () => {
    const refetch = answer({ updated_by_name: 'Asha Rao' });
    renderWithProviders(<AiLimitSettingsPage />);
    expect(screen.getByText(/Last changed by Asha Rao/)).toBeInTheDocument();
    await change();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Saved'));
    expect(mutationOf(Q.UPDATE_AI_LIMIT_SETTINGS)).toHaveBeenCalledWith({ variables: { input: expect.objectContaining({ default_user_usd: 7 }) } });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('says why a save failed', async () => {
    answer();
    mutationOf(Q.UPDATE_AI_LIMIT_SETTINGS).mockRejectedValueOnce(new Error('Access Denied'));
    renderWithProviders(<AiLimitSettingsPage />);
    expect(screen.getByText('The rules every limit follows.')).toBeInTheDocument();
    await change();
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Access Denied'));
  });

  it('waits, says when it could not load, and shows nothing for nothing', () => {
    answerQuery(Q.AI_LIMIT_SETTINGS, { loading: true });
    const first = renderWithProviders(<AiLimitSettingsPage />);
    expect(screen.queryByTestId('ai-limit-settings-form')).not.toBeInTheDocument();
    first.unmount();
    answerQuery(Q.AI_LIMIT_SETTINGS, { error: new Error('down') });
    const second = renderWithProviders(<AiLimitSettingsPage />);
    expect(screen.getByText('Could not load this page. Try again.')).toBeInTheDocument();
    second.unmount();
    answerQuery(Q.AI_LIMIT_SETTINGS, {});
    renderWithProviders(<AiLimitSettingsPage />);
    expect(screen.queryByTestId('ai-limit-settings-form')).not.toBeInTheDocument();
  });
});

describe('the small pieces', () => {
  const t = ((key: string, options?: { vars?: Record<string, unknown> }) => `${key}${options?.vars ? JSON.stringify(options.vars) : ''}`) as never;

  it('prints what is used against the ceiling there is', () => {
    expect(usedText(allowance(), t)).toBe('ai.limits.usedOf{"used":"$1.25","limit":"$5"}');
    expect(usedText(allowance({ limit_usd: null }), t)).toBe('$1.25');
    expect(tokensText(allowance(), t)).toBe((1200).toLocaleString());
    expect(tokensText(allowance({ limit_tokens: 5000 }), t)).toContain('ai.limits.usedOf');
  });

  it('lists a few lines, names what was not recorded, and is silent with none', () => {
    const { container, rerender } = renderWithProviders(<UsageLines title="By app" rows={[]} />);
    expect(container.querySelector('p')).toBeNull();
    rerender(<UsageLines title="By app" rows={Array.from({ length: 8 }, (_, i) => row({ key: String(i), name: i === 0 ? '' : `App ${i}` }))} />);
    expect(screen.getByText('Not recorded')).toBeInTheDocument();
    expect(screen.queryByText('App 7')).not.toBeInTheDocument();
    act(() => undefined);
  });
});
