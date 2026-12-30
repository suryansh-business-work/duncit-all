import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import LeavePage from '../../src/pages/leave';
import { APPLY_LEAVE, CANCEL_MY_LEAVE, DECIDE_LEAVE_REQUEST } from '../../src/pages/leave/queries';
import { renderWithProviders } from '../testkit';
import { makeLeaveRow, makeOverview, mutationMock, myLeaveOverviewMock, myLeaveRequestsMock, myTeamLeaveRequestsMock } from '../mocks';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../mocks/date-picker.mock')).TextDatePicker,
}));

const REQUEST_ID = '00000000-0000-4000-8000-0000000000c1';
const TEAM_ROW = makeLeaveRow({ id: 'lr-9', employee_name: 'Asha Rao', can_cancel: false });
/** Already decided, so there is nothing left to do on it. */
const DECIDED_TEAM_ROW = makeLeaveRow({ id: 'lr-8', employee_name: 'Ravi Kumar', status: 'APPROVED', can_cancel: false, decision_note: 'Enjoy' });
/** A started half day: past cancelling, with the manager's note and no reason given. */
const LOCKED_ROW = makeLeaveRow({ id: 'lr-2', leave_type_name: 'Sick leave', start_date: '2026-11-03', end_date: '2026-11-03', half_day: 'SECOND_HALF', days: 0.5, reason: null, status: 'APPROVED', can_cancel: false, decision_note: 'Get well soon' });

/** Employee > My Leave, mounted at /leave or /leave/team as App.tsx routes it. */
const renderLeave = (mocks: MockedResponse[], path = '/leave') =>
  renderWithProviders(<></>, {
    mocks,
    initialEntries: [path],
    routes: (
      <>
        <Route path="/leave" element={<LeavePage />} />
        <Route path="/leave/team" element={<LeavePage />} />
      </>
    ),
  });

const managerMocks = (extra: MockedResponse[] = [], teamPending = 2) => [
  myLeaveOverviewMock(makeOverview({ is_manager: true, team_pending: teamPending })),
  myLeaveRequestsMock([makeLeaveRow()]),
  myTeamLeaveRequestsMock([TEAM_ROW, DECIDED_TEAM_ROW]),
  ...extra,
];

const openRowMenu = async (name: string | RegExp, item: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
  fireEvent.click(await screen.findByTestId(`row-actions-menu-${item}`));
};

beforeEach(() => {
  // The leave asked for below is in December 2026; the form only offers days from a week ago on.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T06:00:00Z') });
  vi.spyOn(crypto, 'randomUUID').mockReturnValue(REQUEST_ID);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('LeavePage — my leave', () => {
  it('says HR has not added me yet when there is no overview', async () => {
    renderLeave([myLeaveOverviewMock(null)]);
    expect(await screen.findByTestId('leave-no-record')).toHaveTextContent('Your leave appears here once HR adds your employee record.');
  });

  it('shows what is left of paid leave, only the days taken of unpaid leave, and what is coming up', async () => {
    renderLeave([myLeaveOverviewMock(makeOverview()), myLeaveRequestsMock([])]);
    const casual = await screen.findByTestId('leave-balance-lt-cl');
    expect(within(casual).getByText('8 available')).toBeInTheDocument();
    expect(within(casual).getByText('12')).toBeInTheDocument();
    expect(within(casual).getByText('Waiting')).toBeInTheDocument();

    const unpaid = screen.getByTestId('leave-balance-lt-lwp');
    expect(within(unpaid).getByText('Unpaid leave has no balance; payroll deducts the days.')).toBeInTheDocument();
    expect(within(unpaid).queryByText('Granted')).not.toBeInTheDocument();
    expect(within(unpaid).getByText('2')).toBeInTheDocument();

    const upcoming = screen.getByRole('list', { name: 'Coming up' });
    expect(within(upcoming).getByText('Casual leave')).toBeInTheDocument();
    expect(within(upcoming).getByText('Approved')).toBeInTheDocument();
    expect(within(upcoming).getByText(/3 days$/)).toBeInTheDocument();
    // A half day says which half rather than counting days.
    expect(within(upcoming).getByText('Sick leave')).toBeInTheDocument();
    expect(within(upcoming).getByText(/First half$/)).toBeInTheDocument();
    // Someone with no reports never sees the team tab.
    expect(screen.queryByTestId('leave-tab-team')).not.toBeInTheDocument();
  });

  it('cannot apply once employment has ended, and says when nothing is set up', async () => {
    renderLeave([myLeaveOverviewMock(makeOverview({ can_apply: false, balances: [], upcoming: [] })), myLeaveRequestsMock([])]);
    expect(await screen.findByText('Your employment has ended, so you can no longer ask for leave.')).toBeInTheDocument();
    expect(screen.queryByTestId('leave-apply')).not.toBeInTheDocument();
    expect(screen.getByTestId('leave-balances-empty')).toHaveTextContent('HR has not set up any leave types yet.');
    expect(screen.getByTestId('leave-upcoming-empty')).toBeInTheDocument();
  });

  it('applies for leave with one request id and closes the dialog once sent', async () => {
    const input = { leave_type_id: 'lt-cl', start_date: '2026-12-10', end_date: '2026-12-11', half_day: null, reason: null, client_request_id: REQUEST_ID };
    const apply = mutationMock(APPLY_LEAVE, { input }, { applyLeave: { __typename: 'HrLeaveRequest', id: 'lr-new', status: 'PENDING' } });
    renderLeave([myLeaveOverviewMock(makeOverview()), myLeaveRequestsMock([]), apply.mock]);
    fireEvent.click(await screen.findByTestId('leave-apply'));
    fireEvent.change(await screen.findByTestId('apply-leave-type'), { target: { value: 'lt-cl' } });
    fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2026-12-11' } });
    fireEvent.click(screen.getByTestId('apply-leave-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Leave request sent'));
    expect(apply.answer).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('apply-leave-form')).not.toBeInTheDocument());
  });

  it('cancels my own request with an optional note', async () => {
    const cancel = mutationMock(CANCEL_MY_LEAVE, { id: 'lr-1', note: null }, { cancelMyLeave: { __typename: 'HrLeaveRequest', id: 'lr-1', status: 'CANCELLED', can_cancel: false } });
    renderLeave([myLeaveOverviewMock(makeOverview()), myLeaveRequestsMock([makeLeaveRow(), LOCKED_ROW]), cancel.mock]);
    // The started half day lists its half and the note, and offers no actions.
    expect(await screen.findByText(/Second half$/)).toBeInTheDocument();
    expect(screen.getByText('Get well soon')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Actions for Sick leave/ })).not.toBeInTheDocument();
    await openRowMenu(/Actions for Casual leave from/, 'cancel');
    expect(await screen.findByText('Cancel this leave request?')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Leave request cancelled'));
    expect(cancel.answer).toHaveBeenCalledTimes(1);
  });
});

describe('LeavePage — team requests', () => {
  it('shows the team tab with its waiting count and opens it at /leave/team', async () => {
    renderLeave(managerMocks());
    const teamTab = await screen.findByTestId('leave-tab-team');
    expect(teamTab).toHaveTextContent('Team requests (2)');
    fireEvent.click(teamTab);
    expect(await screen.findByText('Leave requests from the people who report to you. Approve or decline the ones that are waiting.')).toBeInTheDocument();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions for the request from Ravi Kumar' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('leave-tab-mine'));
    expect(await screen.findByTestId('leave-apply')).toBeInTheDocument();
  });

  it('opens the team view straight from a notification link', async () => {
    renderLeave(managerMocks([], 0), '/leave/team');
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByTestId('leave-tab-team')).toHaveAttribute('aria-selected', 'true');
    // Nothing waiting: the tab carries no count.
    expect(screen.getByTestId('leave-tab-team')).toHaveTextContent(/^Team requests$/);
  });

  it('shows my own leave at /leave/team to someone with no reports', async () => {
    renderLeave([myLeaveOverviewMock(makeOverview()), myLeaveRequestsMock([])], '/leave/team');
    expect(await screen.findByTestId('leave-apply')).toBeInTheDocument();
    expect(screen.queryByTestId('leave-tab-team')).not.toBeInTheDocument();
  });

  it('will not decline without a reason, then sends the reason', async () => {
    const decide = mutationMock(
      DECIDE_LEAVE_REQUEST,
      { id: 'lr-9', approve: false, note: 'Launch week' },
      { decideLeaveRequest: { __typename: 'HrLeaveRequest', id: 'lr-9', status: 'REJECTED' } },
    );
    renderLeave(managerMocks([decide.mock]), '/leave/team');
    await openRowMenu('Actions for the request from Asha Rao', 'decline');
    expect(await screen.findByText('Decline leave for Asha Rao?')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(decide.answer).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId('leave-note-input'), { target: { value: 'Launch week' } });
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Leave declined'));
    expect(decide.answer).toHaveBeenCalledTimes(1);
  });

  it('approves without a note', async () => {
    const decide = mutationMock(DECIDE_LEAVE_REQUEST, { id: 'lr-9', approve: true, note: null }, { decideLeaveRequest: { __typename: 'HrLeaveRequest', id: 'lr-9', status: 'APPROVED' } });
    renderLeave(managerMocks([decide.mock]), '/leave/team');
    await openRowMenu('Actions for the request from Asha Rao', 'approve');
    expect(await screen.findByText('Approve leave for Asha Rao?')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Leave approved'));
    expect(decide.answer).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog open and shows the server’s reason when a decision is refused', async () => {
    const refused: MockedResponse = {
      request: { query: DECIDE_LEAVE_REQUEST, variables: { id: 'lr-9', approve: true, note: null } },
      result: { errors: [{ message: 'This request was already decided', extensions: { code: 'CONFLICT' } }] },
    };
    renderLeave(managerMocks([refused]), '/leave/team');
    await openRowMenu('Actions for the request from Asha Rao', 'approve');
    fireEvent.click(await screen.findByTestId('leave-note-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('This request was already decided'));
    expect(screen.getByText('Approve leave for Asha Rao?')).toBeInTheDocument();
  });
});
