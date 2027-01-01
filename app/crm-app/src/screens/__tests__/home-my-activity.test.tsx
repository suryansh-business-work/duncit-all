import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { formatDate, formatDay } from '@duncit/datetime';
import { crmActivityDay, crmActivityMonthLabel, crmActivityWindow } from '@duncit/utils';

import { CrmAppMyActivityDocument } from '@/graphql/myActivity';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { MyActivityCard } from '../home/MyActivityCard';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/**
 * Home › Your recent activity — the twin of the CRM portal home's card: Today
 * first, the same periods and windows, the same tiles and breakdown, and a
 * failed read says why with a retry.
 */

const request = gqlRequest as jest.Mock;
const open = DateTimePickerAndroid.open as jest.Mock;
const today = () => new Date();

const report = (input: { from: string; to: string }, over: Record<string, unknown> = {}) => ({
  from: input.from,
  to: input.to,
  bucket: 'DAY',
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

type Answer = (input: { from: string; to: string }) => unknown;
let answer: Answer;
const serve = () =>
  request.mockImplementation(
    async (doc: unknown, vars: { input: { from: string; to: string } }) => {
      if (doc !== CrmAppMyActivityDocument) throw new Error('unexpected document');
      return { crmMyActivity: await answer(vars.input) };
    },
  );
const inputs = () => request.mock.calls.map(([, vars]) => vars.input);
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));

beforeEach(() => {
  jest.clearAllMocks();
  answer = (input) => report(input);
  serve();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('Your recent activity on Home', () => {
  it('opens on Today and shows calls, stage changes and manual logs with a day-by-day breakdown', async () => {
    renderWithTheme(<MyActivityCard />);
    const day = crmActivityDay(today());
    expect(screen.getByText('Your recent activity')).toBeOnTheScreen();
    expect(await screen.findByTestId('activity-tile-calls')).toHaveTextContent(
      /Calls made.*to 5 different people.*7/,
    );
    expect(screen.getByTestId('activity-tile-status_changes')).toHaveTextContent(
      /Lead status changes.*3/,
    );
    expect(screen.getByTestId('activity-tile-manual_logs')).toHaveTextContent(
      /2 added · 1 edited · 1 deleted.*4/,
    );
    expect(screen.getByText('Day by day')).toBeOnTheScreen();
    expect(screen.getByTestId(`activity-row-${day}`)).toHaveTextContent(
      new RegExp(`${formatDay(day)}.*7.*3.*4`),
    );
    expect(inputs()).toEqual([{ from: day, to: day }]);
    expect(screen.queryByTestId('activity-anchor')).toBeNull();
  });

  it('says so when nothing was done in the period', async () => {
    answer = (input) => report(input, { calls: 0, status_changes: 0, manual_logs: 0 });
    renderWithTheme(<MyActivityCard />);
    expect(await screen.findByTestId('activity-empty')).toHaveTextContent(
      'No activity in this period yet.',
    );
  });

  it('steps a month back and forth, never past this month', async () => {
    const now = today();
    const lastMonthAnchor = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    renderWithTheme(<MyActivityCard />);
    await screen.findByTestId('activity-tile-calls');

    await press('activity-period-month');
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(
      crmActivityMonthLabel(crmActivityDay(new Date(now.getFullYear(), now.getMonth(), 1))),
    );
    expect(screen.getByTestId('activity-next')).toBeDisabled();
    await waitFor(() =>
      expect(inputs().at(-1)).toEqual(crmActivityWindow({ period: 'month', anchor: now })),
    );

    await press('activity-previous');
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(
      crmActivityMonthLabel(crmActivityDay(lastMonthAnchor)),
    );
    await waitFor(() =>
      expect(inputs().at(-1)).toEqual(
        crmActivityWindow({ period: 'month', anchor: lastMonthAnchor }),
      ),
    );
    expect(screen.getByTestId('activity-next')).not.toBeDisabled();

    await press('activity-next');
    await waitFor(() =>
      expect(inputs().at(-1)).toEqual(crmActivityWindow({ period: 'month', anchor: now })),
    );
  });

  it('names a year by its number with a month-by-month breakdown, and a day in the admin’s date format', async () => {
    // Mid-year, so the year's window differs from today's: on 1 January they are
    // the same two days and one mocked answer would serve both.
    jest.useFakeTimers({ advanceTimers: true }).setSystemTime(new Date('2027-06-15T12:00:00'));
    const yearStart = `${today().getFullYear()}-01-01`;
    answer = (input) =>
      input.from === yearStart
        ? report(input, {
            bucket: 'MONTH',
            trend: [{ period: yearStart, calls: 7, status_changes: 3, manual_logs: 4 }],
          })
        : report(input);
    renderWithTheme(<MyActivityCard />);
    await press('activity-period-year');
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(String(today().getFullYear()));
    expect(await screen.findByText('Month by month')).toBeOnTheScreen();
    expect(screen.getByTestId(`activity-row-${yearStart}`)).toHaveTextContent(
      new RegExp(crmActivityMonthLabel(yearStart)),
    );

    await press('activity-period-date');
    expect(screen.getByTestId('activity-anchor')).toHaveTextContent(formatDate(today()));
    expect(await screen.findByText('Day by day')).toBeOnTheScreen();
  });

  it('reads the last three months with no stepper', async () => {
    renderWithTheme(<MyActivityCard />);
    await press('activity-period-last3Months');
    expect(screen.queryByTestId('activity-anchor')).toBeNull();
    await waitFor(() =>
      expect(inputs().at(-1)).toEqual(
        crmActivityWindow({ period: 'last3Months', anchor: today() }),
      ),
    );
  });

  it('asks for both days on Custom, then reads the From–To window', async () => {
    renderWithTheme(<MyActivityCard />);
    await screen.findByTestId('activity-tile-calls');
    await press('activity-period-custom');
    expect(screen.getByTestId('activity-pick-both')).toHaveTextContent(
      'Pick a From and a To day to see your activity.',
    );
    expect(screen.queryByTestId('activity-tile-calls')).toBeNull();

    open.mockImplementationOnce(({ onChange }) => onChange({ type: 'set' }, new Date(2026, 10, 1)));
    await press('activity-from');
    expect(screen.getByTestId('activity-pick-both')).toBeOnTheScreen();
    open.mockImplementationOnce(({ onChange }) =>
      onChange({ type: 'set' }, new Date(2026, 10, 30)),
    );
    await press('activity-to');
    await waitFor(() => expect(inputs().at(-1)).toEqual({ from: '2026-11-01', to: '2026-11-30' }));
    expect(await screen.findByTestId('activity-tile-calls')).toBeOnTheScreen();
  });

  it('says why it could not load, and retries', async () => {
    answer = () => {
      throw new Error('Access Denied');
    };
    renderWithTheme(<MyActivityCard />);
    expect(await screen.findByText('Access Denied')).toBeOnTheScreen();
    answer = (input) => report(input, { calls: 2 });
    await press('state-retry');
    expect(await screen.findByTestId('activity-tile-calls')).toHaveTextContent(/2$/);
  });
});
