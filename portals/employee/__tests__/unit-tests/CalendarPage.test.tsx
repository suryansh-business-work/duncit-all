import { describe, expect, it } from 'vitest';
import { Route, useLocation } from 'react-router';
import { fireEvent, screen, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { formatMonthKey, monthKeyOf, shiftMonthKey } from '@duncit/utils';
import CalendarPage from '../../src/pages/calendar';
import { eventDayKeys } from '../../src/pages/calendar/calendar-days';
import { MY_HR_CALENDAR } from '../../src/pages/calendar/queries';
import { renderWithProviders } from '../testkit';
import { calendarEvent, myHrCalendarMock } from '../mocks';

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>;
}

const renderCalendar = (mocks: MockedResponse[], search = '?month=2026-11') =>
  renderWithProviders(<></>, {
    mocks,
    initialEntries: [`/calendar${search}`],
    routes: (
      <Route
        path="/calendar"
        element={
          <>
            <CalendarPage />
            <LocationProbe />
          </>
        }
      />
    ),
  });

const NOVEMBER = [
  calendarEvent({ kind: 'HOLIDAY', start_date: '2026-11-14', end_date: '2026-11-14', name: 'Diwali' }),
  calendarEvent({ kind: 'LEAVE', start_date: '2026-11-20', end_date: '2026-11-21', name: 'Casual leave', status: 'APPROVED' }),
  calendarEvent({ kind: 'TEAM_LEAVE', start_date: '2026-11-28', end_date: '2026-12-02', name: 'Asha Rao', detail: 'Casual leave', status: 'PENDING', half_day: 'FIRST_HALF' }),
  calendarEvent({ kind: 'TARGET_DUE', start_date: '2026-11-30', end_date: '2026-11-30', ref_month: '2026-11' }),
  calendarEvent({ kind: 'PAYDAY', start_date: '2026-11-30', end_date: '2026-11-30', status: 'EXPECTED', ref_month: '2026-11' }),
];

describe('CalendarPage', () => {
  it('reads the month from the URL and writes each event in words', async () => {
    renderCalendar([myHrCalendarMock('2026-11', NOVEMBER)]);
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('November 2026');
    const agenda = await screen.findByTestId('calendar-agenda');
    expect(within(agenda).getByText('Diwali')).toBeInTheDocument();
    expect(within(agenda).getByText('Holiday')).toBeInTheDocument();
    expect(within(agenda).getByText('Asha Rao — Casual leave')).toBeInTheDocument();
    expect(within(agenda).getByText(/Waiting · First half$/)).toBeInTheDocument();
    expect(within(agenda).getByText(/Approved$/)).toBeInTheDocument();
    expect(within(agenda).getByText('Report on your November 2026 target')).toBeInTheDocument();
    expect(within(agenda).getByText('Salary for November 2026')).toBeInTheDocument();
    expect(within(agenda).getByText(/Expected, from the pay day setting$/)).toBeInTheDocument();
  });

  it('marks the days that have something on, inside this month only', async () => {
    renderCalendar([myHrCalendarMock('2026-11', NOVEMBER)]);
    expect(await screen.findByTestId('calendar-mark-2026-11-14')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-mark-2026-11-29')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar-mark-2026-11-15')).not.toBeInTheDocument();
  });

  it('moves a month at a time through the URL', async () => {
    renderCalendar([
      myHrCalendarMock('2026-11', NOVEMBER),
      myHrCalendarMock('2026-12', []),
      myHrCalendarMock('2026-10', [calendarEvent({ kind: 'PAYDAY', start_date: '2026-10-31', end_date: '2026-10-31', status: 'SCHEDULED', ref_month: '2026-10' })]),
    ]);
    await screen.findByTestId('calendar-agenda');

    fireEvent.click(screen.getByTestId('calendar-next'));
    expect(screen.getByTestId('location')).toHaveTextContent('?month=2026-12');
    expect(screen.getByTestId('calendar-month')).toHaveTextContent('December 2026');
    expect(await screen.findByTestId('calendar-agenda-empty')).toHaveTextContent('Nothing on the calendar this month.');

    fireEvent.click(screen.getByTestId('calendar-prev'));
    fireEvent.click(screen.getByTestId('calendar-prev'));
    expect(screen.getByTestId('location')).toHaveTextContent('?month=2026-10');
    expect(await screen.findByText(/Released by Finance$/)).toBeInTheDocument();
  });

  it('falls back to this month for an unreadable month, and jumps back to it from elsewhere', async () => {
    const thisMonth = monthKeyOf(new Date());
    const nextMonth = shiftMonthKey(thisMonth, 1);
    renderCalendar([myHrCalendarMock(thisMonth, []), myHrCalendarMock(nextMonth, [])], '?month=13-2026');
    expect(screen.getByTestId('calendar-month')).toHaveTextContent(formatMonthKey(thisMonth));
    expect(screen.queryByTestId('calendar-today')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('calendar-next'));
    fireEvent.click(await screen.findByTestId('calendar-today'));
    expect(screen.getByTestId('location')).toHaveTextContent(`?month=${thisMonth}`);
  });

  it('says so when the month cannot be loaded', async () => {
    renderCalendar([{ request: { query: MY_HR_CALENDAR, variables: { month: '2026-11' } }, result: { errors: [{ message: 'boom' }] } }]);
    expect(await screen.findByText('Could not load the calendar.')).toBeInTheDocument();
  });
});

describe('eventDayKeys', () => {
  it('spreads a run of days over the month it is shown in, skipping unreadable dates', () => {
    const keys = eventDayKeys(
      [
        { start_date: '2026-10-30', end_date: '2026-11-02' },
        { start_date: '2026-11-10', end_date: '2026-11-10' },
        { start_date: 'soon', end_date: '2026-11-12' },
      ],
      '2026-11',
    );
    expect([...keys].sort((a, b) => a.localeCompare(b))).toEqual(['2026-11-01', '2026-11-02', '2026-11-10']);
  });
});
