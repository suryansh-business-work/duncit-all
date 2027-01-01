import '../helpers/agGridEnv';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { formatDate, formatDay } from '@duncit/datetime';
import { crmActivityDay, crmActivityMonthLabel, crmActivityWindow, type CrmActivityWindow } from '@duncit/utils';
import { MY_ACTIVITY, type MyActivity } from '@/api/myActivity.gql';
import MyActivityCard from '@/pages/dashboard/my-activity/MyActivityCard';
import { renderWithApollo } from '../helpers/renderWithApollo';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../helpers/pickerStub')).PickerStub,
}));

const today = () => new Date();
const windowOf = (period: 'today' | 'month' | 'year' | 'last3Months', anchor = today()) => crmActivityWindow({ period, anchor }) as CrmActivityWindow;

const report = (input: CrmActivityWindow, over: Partial<MyActivity> = {}) => ({
  __typename: 'CrmMyActivity' as const,
  from: input.from,
  to: input.to,
  bucket: 'DAY' as const,
  calls: 7,
  people_called: 5,
  status_changes: 3,
  manual_logs: 4,
  manual_logs_added: 2,
  manual_logs_edited: 1,
  manual_logs_deleted: 1,
  trend: [{ period: input.from, calls: 7, status_changes: 3, manual_logs: 4 }],
  ...over,
});

const mockFor = (input: CrmActivityWindow, answer: ReturnType<typeof report> | GraphQLError): MockedResponse => ({
  request: { query: MY_ACTIVITY, variables: { input } },
  result: answer instanceof GraphQLError ? { errors: [answer] } : { data: { crmMyActivity: answer } },
});

const pickPeriod = (period: string) => fireEvent.click(screen.getByTestId(`activity-period-${period}`));

describe('Your recent activity on the CRM home', () => {
  // A mid-month day: on the 1st, "today", "this month" and "this year" are one
  // and the same window, so the answers mocked for each could not be told apart.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 5, 17, 12));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('opens on Today and shows calls, stage changes and manual logs with a day-by-day breakdown', async () => {
    const input = windowOf('today');
    renderWithApollo(<MyActivityCard />, [mockFor(input, report(input))]);

    expect(screen.getByRole('heading', { name: 'Your recent activity', level: 2 })).toBeInTheDocument();
    expect(screen.getByTestId('activity-period-today')).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByTestId('activity-tile-calls')).toHaveTextContent('7');
    expect(screen.getByTestId('activity-tile-calls')).toHaveTextContent('to 5 different people');
    expect(screen.getByTestId('activity-tile-status_changes')).toHaveTextContent('3');
    expect(screen.getByTestId('activity-tile-manual_logs')).toHaveTextContent('2 added · 1 edited · 1 deleted');
    expect(screen.getByRole('heading', { name: 'Day by day', level: 3 })).toBeInTheDocument();
    expect(await screen.findByText(formatDay(input.from))).toBeInTheDocument();
    // Today has no stepper: it is always today.
    expect(screen.queryByTestId('activity-anchor')).not.toBeInTheDocument();
  });

  it('says so when nothing was done in the period', async () => {
    const input = windowOf('today');
    renderWithApollo(<MyActivityCard />, [mockFor(input, report(input, { calls: 0, people_called: 0, status_changes: 0, manual_logs: 0, manual_logs_added: 0, manual_logs_edited: 0, manual_logs_deleted: 0 }))]);
    expect(await screen.findByTestId('activity-empty')).toHaveTextContent('No activity in this period yet.');
  });

  it('steps a month back and forth, never past this month, asking the server again on the way back so the numbers are fresh', async () => {
    const now = today();
    const thisMonth = windowOf('month', now);
    const lastMonthAnchor = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonth = windowOf('month', lastMonthAnchor);
    const today_ = windowOf('today');
    renderWithApollo(<MyActivityCard />, [mockFor(today_, report(today_)), mockFor(thisMonth, report(thisMonth, { calls: 11 })), mockFor(lastMonth, report(lastMonth, { calls: 40 })), mockFor(thisMonth, report(thisMonth, { calls: 12 }))]);

    pickPeriod('month');
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(crmActivityMonthLabel(crmActivityDay(new Date(now.getFullYear(), now.getMonth(), 1))));
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await waitFor(() => expect(screen.getByTestId('activity-tile-calls')).toHaveTextContent('11'));

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(crmActivityMonthLabel(crmActivityDay(lastMonthAnchor)));
    await waitFor(() => expect(screen.getByTestId('activity-tile-calls')).toHaveTextContent('40'));

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByTestId('activity-tile-calls')).toHaveTextContent('12'));
  });

  it('names a year by its number and a single day in the admin’s date format', async () => {
    const today_ = windowOf('today');
    const year = windowOf('year');
    renderWithApollo(<MyActivityCard />, [mockFor(today_, report(today_)), mockFor(today_, report(today_)), mockFor(year, report(year, { bucket: 'MONTH', trend: [{ period: `${year.from.slice(0, 7)}-01`, calls: 7, status_changes: 3, manual_logs: 4 }] }))]);

    pickPeriod('year');
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(String(today().getFullYear()));
    expect(await screen.findByRole('heading', { name: 'Month by month', level: 3 })).toBeInTheDocument();
    expect(await screen.findByText(crmActivityMonthLabel(`${year.from.slice(0, 7)}-01`))).toBeInTheDocument();

    pickPeriod('date');
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(formatDate(today()));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Day by day', level: 3 })).toBeInTheDocument());
  });

  it('asks for both days on Custom, then reads the From–To window', async () => {
    const today_ = windowOf('today');
    const custom = { from: '2026-11-01', to: '2026-11-30' };
    renderWithApollo(<MyActivityCard />, [mockFor(today_, report(today_)), mockFor(custom, report(custom, { status_changes: 9 }))]);
    await screen.findByTestId('activity-tile-calls');

    pickPeriod('custom');
    expect(screen.getByText('Pick a From and a To day to see your activity.')).toBeInTheDocument();
    expect(screen.queryByTestId('activity-tile-calls')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-01T00:00:00' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'not a day' } });
    expect(screen.getByText('Pick a From and a To day to see your activity.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-30T00:00:00' } });
    await waitFor(() => expect(screen.getByTestId('activity-tile-status_changes')).toHaveTextContent('9'));
  });

  it('keeps the period when the pressed one is pressed again, and offers no stepper for the last 3 months', async () => {
    const today_ = windowOf('today');
    const three = windowOf('last3Months');
    renderWithApollo(<MyActivityCard />, [mockFor(today_, report(today_)), mockFor(three, report(three))]);
    pickPeriod('today');
    expect(screen.getByTestId('activity-period-today')).toHaveAttribute('aria-pressed', 'true');
    pickPeriod('last3Months');
    expect(screen.queryByTestId('activity-anchor')).not.toBeInTheDocument();
    await screen.findByTestId('activity-tile-calls');
  });

  it('says it could not load, and tries again on Retry', async () => {
    const input = windowOf('today');
    renderWithApollo(<MyActivityCard />, [mockFor(input, new GraphQLError('Access Denied')), mockFor(input, report(input, { calls: 2 }))]);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Your activity could not be loaded.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByTestId('activity-tile-calls')).toHaveTextContent('2'));
  });
});
