import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { formatDay } from '@duncit/app-settings';
import { dayKeyOf, formatMonthKey, monthKeyOf } from '@duncit/utils';
import HrDashboardCards from '../../src/pages/dashboard/HrDashboardCards';
import { renderWithProviders } from '../testkit';
import {
  calendarEvent,
  makeOverview,
  makePayslipSummary,
  makeSubmission,
  makeTarget,
  myHrCalendarMock,
  myLeaveOverviewMock,
  myPayslipsMock,
  myTargetsTableMock,
} from '../mocks';

const now = new Date();
const thisMonth = monthKeyOf(now);
const today = dayKeyOf(now);

const link = (testId: string) => screen.getByTestId(`${testId}-open`);

describe('HrDashboardCards', () => {
  it('summarises this month’s target, the latest payslip, leave left and the next holiday', async () => {
    renderWithProviders(<HrDashboardCards />, {
      mocks: [
        myTargetsTableMock([makeTarget({ month: thisMonth, status: 'SUBMITTED', submission: makeSubmission({ completion_percent: 80 }) })]),
        myPayslipsMock([makePayslipSummary(), makePayslipSummary({ id: 'ps-10', month: '2026-10' })]),
        myLeaveOverviewMock(makeOverview({ is_manager: true, team_pending: 2 })),
        myHrCalendarMock(thisMonth, [
          calendarEvent({ kind: 'HOLIDAY', start_date: '2000-01-01', end_date: '2000-01-01', name: 'Long gone' }),
          calendarEvent({ kind: 'TEAM_LEAVE', start_date: today, end_date: today, name: 'Asha Rao', detail: 'Casual leave', status: 'APPROVED' }),
          calendarEvent({ kind: 'HOLIDAY', start_date: today, end_date: today, name: 'Founders Day' }),
        ]),
      ],
    });

    const target = await screen.findByTestId('dash-target');
    expect(within(target).getByText(formatMonthKey(thisMonth))).toBeInTheDocument();
    expect(within(target).getByText('Reported 80% complete')).toBeInTheDocument();
    expect(link('dash-target')).toHaveAttribute('href', '/targets/tgt-1');

    const payslip = await screen.findByTestId('dash-payslip');
    expect(within(payslip).getByText('₹84,250.50')).toBeInTheDocument();
    expect(within(payslip).getByText('Net pay for November 2026')).toBeInTheDocument();
    expect(link('dash-payslip')).toHaveAttribute('href', '/payslips/ps-11');

    const leave = await screen.findByTestId('dash-leave');
    expect(within(leave).getByText('Casual leave')).toBeInTheDocument();
    expect(within(leave).getByText('8 available')).toBeInTheDocument();
    // Unpaid leave has no balance to show.
    expect(within(leave).queryByText('Leave without pay')).not.toBeInTheDocument();
    expect(within(leave).getByTestId('dash-leave-team')).toHaveTextContent('Team requests waiting: 2');

    const next = await screen.findByTestId('dash-next');
    expect(within(next).getByText('Founders Day')).toBeInTheDocument();
    expect(within(next).getByText(`On ${formatDay(today)}`)).toBeInTheDocument();
    expect(within(next).queryByText('Long gone')).not.toBeInTheDocument();
  });

  it('shows the goals still to report on before a report is filed', async () => {
    renderWithProviders(<HrDashboardCards />, {
      mocks: [myTargetsTableMock([makeTarget({ month: thisMonth })]), myPayslipsMock([]), myLeaveOverviewMock(null), myHrCalendarMock(thisMonth, [])],
    });
    expect(await screen.findByText('Goals to report on: 2')).toBeInTheDocument();
  });

  it('stays friendly before HR has added the employee or anything has happened yet', async () => {
    renderWithProviders(<HrDashboardCards />, {
      mocks: [myTargetsTableMock([]), myPayslipsMock([]), myLeaveOverviewMock(null), myHrCalendarMock(thisMonth, [])],
    });
    expect(await screen.findByTestId('dash-target-empty')).toHaveTextContent(`No target has been set for ${formatMonthKey(thisMonth)} yet.`);
    expect(await screen.findByTestId('dash-payslip-empty')).toHaveTextContent('No payslips yet.');
    expect(await screen.findByTestId('dash-leave-empty')).toHaveTextContent('No paid leave balance yet.');
    expect(await screen.findByTestId('dash-next-empty')).toHaveTextContent('No holiday or payday left this month.');
    expect(link('dash-target')).toHaveAttribute('href', '/targets');
    expect(link('dash-payslip')).toHaveAttribute('href', '/payslips');
  });

  it('lets each card fail on its own without taking the dashboard down', async () => {
    renderWithProviders(<HrDashboardCards />, { mocks: [] });
    expect(await screen.findAllByText('Could not load this right now.')).toHaveLength(4);
    expect(link('dash-leave')).toHaveAttribute('href', '/leave');
    expect(link('dash-next')).toHaveAttribute('href', '/calendar');
  });
});
