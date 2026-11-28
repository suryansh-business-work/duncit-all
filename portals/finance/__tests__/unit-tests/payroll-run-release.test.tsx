/**
 * Finance › Payroll › one run: releasing it and sending it back to HR. What is
 * asserted is the safety of the money path: the figures are the server's own
 * count, nothing is sent before the explicit confirmation, the revision on
 * screen goes with the release so a run that changed is refused (and re-read),
 * a double press sends once, a refusal stays on screen with the server's
 * reason, and sending back needs a note.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { addDaysYmd, dayKeyInZone } from '@duncit/utils';
import { notifySuccess } from './mocks/dialogs';
import { resetTableControls, tableControls } from './mocks/table';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { mountRun, openRelease, pickPayDate, runBase, toConfirmation } from '../payroll-dom';
import {
  RUN_ID,
  STALE_MESSAGE,
  historyMock,
  makeRun,
  releaseConflictMock,
  releaseMock,
  returnMock,
  runMock,
  settingsMock,
} from '../mocks/payroll.mock';

/** The admin zone the console falls back to while its settings are unanswered — the day the server calls today. */
const today = dayKeyInZone(Date.now(), 'Asia/Kolkata');

/** The run as first read (revision 4), then as the server has it after HR changed it (revision 6). */
const changedRun = (over: Parameters<typeof makeRun>[0]) => [
  runMock(makeRun(), { maxUsageCount: 1 }),
  runMock(makeRun({ revision: 6, ...over })),
  settingsMock(),
  historyMock(),
];

beforeEach(() => {
  resetTableControls();
  resetUserContext();
  notifySuccess.mockClear();
  tableControls.rowsByKey = { hrPayrollLinesTable: [] };
  userContextControls.user = { user_id: 'user-fin-ravi', roles: ['FINANCE_MANAGER'] };
});

describe('releasing a payroll', () => {
  it('shows what the server says will be paid, then releases for the chosen day, note and revision only once confirmed', async () => {
    const sent: Array<Record<string, unknown>> = [];
    const payDay = addDaysYmd(today, 3);
    mountRun([...runBase(), releaseMock({ sent })]);
    const dialog = await openRelease();
    expect(within(dialog).getByText('₹1,80,000.00')).toBeInTheDocument();
    expect(within(dialog).getByText(/Held salaries not paid now: 1\./)).toBeInTheDocument();

    pickPayDate(payDay);
    fireEvent.change(within(dialog).getByLabelText(/^Note/), { target: { value: 'Pay before the festival' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Review release' }));
    const confirm = await screen.findByRole('dialog', { name: 'Release and pay November 2026?' });
    expect(confirm).toHaveTextContent('Salaries to pay: 2. Net total: ₹1,80,000.00.');
    expect(sent).toHaveLength(0);

    fireEvent.click(within(confirm).getByRole('button', { name: 'Release and pay' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Payroll released. Each salary shows as paid once Razorpay confirms it.'));
    expect(sent).toEqual([{ id: RUN_ID, pay_on: payDay, note: 'Pay before the festival', expected_revision: 4 }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps a refused release on screen with the server’s reason', async () => {
    mountRun([...runBase(), releaseMock({ fail: 'Bank details are missing for Meera Nair. Send the payroll back to HR.' })]);
    const confirm = await toConfirmation();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Release and pay' }));
    expect(await within(confirm).findByText('Bank details are missing for Meera Nair. Send the payroll back to HR.')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('releases once, with no note, when the confirmation is pressed twice in one go', async () => {
    const sent: Array<Record<string, unknown>> = [];
    mountRun([...runBase(), releaseMock({ sent })]);
    const confirm = await toConfirmation();
    const button = within(confirm).getByRole('button', { name: 'Release and pay' });
    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledTimes(1));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ id: RUN_ID, note: null, expected_revision: 4 });
  });
});

describe('releasing a payroll that changed after it was opened', () => {
  it('shows the server’s message, re-reads the run, and only releases the new figures on a second confirmation', async () => {
    const sent: Array<Record<string, unknown>> = [];
    mountRun([
      ...changedRun({ payable: { __typename: 'HrPayrollPayable', count: 3, net: 270000, held: 0 } }),
      releaseConflictMock(sent),
      releaseMock({ sent }),
    ]);
    const confirm = await toConfirmation();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Release and pay' }));

    expect(await within(confirm).findByText(STALE_MESSAGE)).toBeInTheDocument();
    // The run was read again: the confirmation now states what the changed run pays.
    await waitFor(() => expect(confirm).toHaveTextContent('Salaries to pay: 3. Net total: ₹2,70,000.00.'));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ expected_revision: 4 });
    expect(notifySuccess).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole('button', { name: 'Release and pay' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledTimes(1));
    expect(sent[1]).toMatchObject({ id: RUN_ID, expected_revision: 6 });
  });

  it('closes the release when the re-read finds HR took the run back', async () => {
    mountRun([...changedRun({ status: 'DRAFT', approved: null, approved_by_id: null }), releaseConflictMock()]);
    const confirm = await toConfirmation();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Release and pay' }));
    expect(await screen.findByText('Draft')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Release payroll' })).not.toBeInTheDocument();
  });
});

describe('sending a payroll back to HR', () => {
  it('needs a note, then returns the run to HR with it', async () => {
    const sent: Array<Record<string, unknown>> = [];
    mountRun([...runBase(), returnMock({ sent })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Send back to HR' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send this payroll back to HR?' });
    expect(dialog).toHaveAccessibleDescription(/The payroll for November 2026 goes back to draft/);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Send back' }));
    expect(await within(dialog).findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(sent).toHaveLength(0);

    fireEvent.change(within(dialog).getByRole('textbox', { name: /What needs to change/ }), { target: { value: 'Fix Meera’s bonus' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Payroll sent back to HR.'));
    expect(sent).toEqual([{ id: RUN_ID, note: 'Fix Meera’s bonus' }]);
  });

  it('keeps a refused send-back on screen', async () => {
    mountRun([...runBase(), returnMock({ fail: 'Only an approved payroll that is not released yet can be sent back' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Send back to HR' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send this payroll back to HR?' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /What needs to change/ }), { target: { value: 'Recheck leave' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send back' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only an approved payroll that is not released yet can be sent back');
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});
