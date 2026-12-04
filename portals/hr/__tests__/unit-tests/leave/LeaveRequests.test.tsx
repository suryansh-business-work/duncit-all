import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import LeaveDecisionDialog from '../../../src/pages/leave/requests/LeaveDecisionDialog';
import LeaveRequestsPanel from '../../../src/pages/leave/requests/LeaveRequestsPanel';
import { leaveActionsFor } from '../../../src/pages/leave/requests/request-columns';
import { renderWithProviders } from '../../testkit';
import { cancelLeaveMock, collectToasts, decideLeaveMock, leaveRequestRecord, leaveRequestsTableMock, refusal } from '../../mocks';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));

describe('leaveActionsFor', () => {
  it('lets HR decide or cancel a waiting request, only cancel an approved one, and nothing after that', () => {
    expect(leaveActionsFor(leaveRequestRecord())).toEqual(['approve', 'decline', 'cancel']);
    expect(leaveActionsFor(leaveRequestRecord({ status: 'APPROVED' }))).toEqual(['cancel']);
    expect(leaveActionsFor(leaveRequestRecord({ status: 'REJECTED' }))).toEqual([]);
    expect(leaveActionsFor(leaveRequestRecord({ status: 'CANCELLED' }))).toEqual([]);
  });
});

describe('LeaveDecisionDialog', () => {
  it('declines only with a reason, and hands the declined request back', async () => {
    const row = leaveRequestRecord();
    const declined = vi.fn(() => ({ data: { decideLeaveRequest: { ...row, status: 'REJECTED', decision_note: 'Quarter-end close' } } }));
    const onChanged = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(<LeaveDecisionDialog decision={{ kind: 'decline', row }} onClose={onClose} onChanged={onChanged} />, {
      mocks: [decideLeaveMock({ id: 'lr1', approve: false, note: 'Quarter-end close' }, declined)],
    });
    expect(screen.getByRole('dialog', { name: 'Decline leave for Meera Nair' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-leave-decline-form-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(declined).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('hr-leave-decline-form-note'), { target: { value: 'Quarter-end close' } });
    fireEvent.click(screen.getByTestId('hr-leave-decline-form-submit'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ id: 'lr1', status: 'REJECTED' })));
    expect(onClose).toHaveBeenCalled();
  });

  it('approves without a note', async () => {
    const row = leaveRequestRecord();
    const approved = vi.fn(() => ({ data: { decideLeaveRequest: { ...row, status: 'APPROVED' } } }));
    renderWithProviders(<LeaveDecisionDialog decision={{ kind: 'approve', row }} onClose={vi.fn()} onChanged={vi.fn()} />, {
      mocks: [decideLeaveMock({ id: 'lr1', approve: true, note: null }, approved)],
    });
    expect(screen.getByRole('dialog', { name: 'Approve 3 days of Casual leave for Meera Nair' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-leave-approve-form-submit'));
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1));
  });

  it('cancels approved leave only with a reason', async () => {
    const row = leaveRequestRecord({ status: 'APPROVED' });
    const cancelled = vi.fn(() => ({ data: { cancelHrLeaveRequest: { ...row, status: 'CANCELLED', cancellation_note: 'Project launch moved' } } }));
    const onChanged = vi.fn();
    renderWithProviders(<LeaveDecisionDialog decision={{ kind: 'cancel', row }} onClose={vi.fn()} onChanged={onChanged} />, {
      mocks: [cancelLeaveMock({ id: 'lr1', note: 'Project launch moved' }, cancelled)],
    });
    fireEvent.click(screen.getByTestId('hr-leave-cancel-form-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hr-leave-cancel-form-note'), { target: { value: 'Project launch moved' } });
    fireEvent.click(screen.getByTestId('hr-leave-cancel-form-submit'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: 'CANCELLED' })));
  });

  it('says why the server refused a decision, and changes nothing', async () => {
    const notices = collectToasts();
    notices.start();
    const message = 'You cannot decide your own leave request';
    const onChanged = vi.fn();
    renderWithProviders(<LeaveDecisionDialog decision={{ kind: 'approve', row: leaveRequestRecord() }} onClose={vi.fn()} onChanged={onChanged} />, {
      mocks: [decideLeaveMock({ id: 'lr1', approve: true, note: null }, refusal(message, 'FORBIDDEN'))],
    });
    fireEvent.click(screen.getByTestId('hr-leave-approve-form-submit'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    notices.stop();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('renders nothing while no request is being decided', () => {
    renderWithProviders(<LeaveDecisionDialog decision={null} onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('LeaveRequestsPanel', () => {
  it('lists requests and offers each the actions its status allows', async () => {
    const waiting = leaveRequestRecord();
    const approved = leaveRequestRecord({
      id: 'lr2',
      employee_name: 'Ravi Menon',
      employee_code: 'EMP-0002',
      status: 'APPROVED',
      routed_to_hr: false,
      paid: false,
      leave_type_name: 'Unpaid leave',
      start_date: '2026-12-21',
      end_date: '2026-12-21',
      half_day: 'FIRST_HALF',
      days: 0.5,
    });
    const declined = leaveRequestRecord({ id: 'lr3', employee_name: 'Anil Rao', employee_code: 'EMP-0003', status: 'REJECTED', start_date: '2026-12-22', end_date: '2026-12-22', days: 1, reason: null });
    renderWithProviders(<LeaveRequestsPanel />, { mocks: [leaveRequestsTableMock([waiting, approved, declined])] });
    const waitingRow = await screen.findByRole('row', { name: /Meera Nair/ });
    const approvedRow = screen.getByRole('row', { name: /Ravi Menon/ });
    const declinedRow = screen.getByRole('row', { name: /Anil Rao/ });
    expect(within(waitingRow).getByText('No manager: HR decides')).toBeInTheDocument();
    expect(within(approvedRow).queryByText('No manager: HR decides')).not.toBeInTheDocument();
    expect(within(approvedRow).getByText('Unpaid')).toBeInTheDocument();
    expect(within(approvedRow).getByText(/First half/)).toBeInTheDocument();
    expect(within(waitingRow).getByText(/ to /)).toBeInTheDocument();
    // A decided request has nothing left for HR to do with it.
    expect(within(declinedRow).queryByRole('button', { name: /Actions for the request/ })).not.toBeInTheDocument();
    fireEvent.click(within(waitingRow).getByRole('button', { name: 'Actions for the request from Meera Nair' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Approve', 'Decline', 'Cancel leave']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Decline' }));
    expect(await screen.findByRole('dialog', { name: 'Decline leave for Meera Nair' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-leave-decline-form-cancel'));
    // The dialog's modal hides the page from assistive tech until it has fully closed.
    fireEvent.click(await within(approvedRow).findByRole('button', { name: 'Actions for the request from Ravi Menon' }));
    await waitFor(() => expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Cancel leave']));
  });

  it('shows a decided request in its row straight away, without reloading the table', async () => {
    const row = leaveRequestRecord();
    const approved = vi.fn(() => ({ data: { decideLeaveRequest: { ...row, status: 'APPROVED' } } }));
    renderWithProviders(<LeaveRequestsPanel />, { mocks: [leaveRequestsTableMock([row]), decideLeaveMock({ id: 'lr1', approve: true, note: null }, approved)] });
    const waitingRow = await screen.findByRole('row', { name: /Meera Nair/ });
    expect(within(waitingRow).getByText('No manager: HR decides')).toBeInTheDocument();
    fireEvent.click(within(waitingRow).getByRole('button', { name: 'Actions for the request from Meera Nair' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Approve' }));
    fireEvent.click(await screen.findByTestId('hr-leave-approve-form-submit'));
    await waitFor(() => expect(within(screen.getByRole('row', { name: /Meera Nair/ })).getByText('Approved')).toBeInTheDocument());
    expect(approved).toHaveBeenCalledTimes(1);
  });

  it('says so when nobody has asked for leave', async () => {
    renderWithProviders(<LeaveRequestsPanel />, { mocks: [leaveRequestsTableMock([])] });
    expect(await screen.findByText('No leave has been asked for yet.')).toBeInTheDocument();
  });
});
