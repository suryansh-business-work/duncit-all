/**
 * Finance › Payroll › one run: reading it, and who may release it. The
 * approver can never release (the button is disabled and says why), nor can a
 * read-only seat, and nobody can while RazorpayX payouts are not set up.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { resetTableControls, tableControls } from './mocks/table';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { mountRun, releaseButton, runBase } from '../payroll-dom';
import { APPROVER_ID, makeReleasedRun, makeRun, runErrorMock, runMock, settingsMock } from '../mocks/payroll.mock';

const infoRows = () => screen.getAllByTestId('info-row').map((row) => row.textContent ?? '');

beforeEach(() => {
  resetTableControls();
  resetUserContext();
  tableControls.rowsByKey = { hrPayrollLinesTable: [] };
  userContextControls.user = { user_id: 'user-fin-ravi', roles: ['FINANCE_MANAGER'] };
});

describe('the run page — reading the run', () => {
  it('shows the guard while the run loads, and on a refused read', async () => {
    const { unmount } = mountRun([runMock(makeRun(), { delay: 60_000 }), settingsMock()]);
    expect(screen.getByTestId('qg-loading')).toBeInTheDocument();
    unmount();

    mountRun([runErrorMock(), settingsMock()]);
    expect(await screen.findByTestId('qg-error')).toBeInTheDocument();
  });

  it('renders nothing when the server answers with no run', async () => {
    mountRun([runMock(null), settingsMock()]);
    await waitFor(() => expect(screen.queryByTestId('qg-loading')).not.toBeInTheDocument());
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('names the month and status, sums the run up, and goes back to the list', async () => {
    mountRun(runBase());
    expect(await screen.findByRole('heading', { name: 'Payroll for November 2026' })).toBeInTheDocument();
    expect(screen.getByText('Approved by HR')).toBeInTheDocument();
    expect(infoRows()).toEqual(
      expect.arrayContaining([
        'Employees3',
        'Held salaries1',
        'Gross pay₹3,00,000.00',
        'Deductions₹30,000.00',
        'Net pay (held salaries included)₹2,70,000.00',
        'Scheduled pay date30 Nov 2026',
        'Paying on—',
        'HR noteAll targets reviewed',
      ]),
    );
    expect(infoRows().some((text) => text.startsWith('Approved byAsha Rao · '))).toBe(true);
    // Not released, so there is no release, no send-back and no payouts yet.
    expect(infoRows().some((text) => text.startsWith('Released by') || text.startsWith('Last sent back by'))).toBe(false);
    expect(screen.queryByRole('group', { name: 'Payouts' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Payroll' }));
    expect(screen.getByTestId('list-probe')).toBeInTheDocument();
  });

  it('shows a released run’s release, its last send-back and where its payouts stand — with no decision left', async () => {
    mountRun(runBase(makeReleasedRun()));
    expect(await screen.findByText('Released')).toBeInTheDocument();
    expect(infoRows()).toEqual(expect.arrayContaining(['Paying on30 Nov 2026', 'What had to changeFix Meera’s bonus']));
    expect(infoRows().some((text) => text.startsWith('Released byRavi Menon · '))).toBe(true);
    // The release carried no note, so there is no note row for it.
    expect(infoRows().some((text) => text.startsWith('Release note'))).toBe(false);

    const payouts = screen.getByRole('group', { name: 'Payouts' });
    for (const label of ['Paid: 1', 'Processing: 2', 'Failed: 1', 'Waiting for the pay date: 0', 'Held: 1']) {
      expect(within(payouts).getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Release payroll' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send back to HR' })).not.toBeInTheDocument();
  });
});

describe('the run page — who may release', () => {
  it('never lets the approver release, and says why beside the button', async () => {
    userContextControls.user = { user_id: APPROVER_ID, roles: ['SUPER_ADMIN'] };
    mountRun(runBase());
    const release = await releaseButton();
    expect(release).toBeDisabled();
    expect(release).toHaveAccessibleDescription('You approved this payroll, so another Finance Manager or Super Admin must release it.');
    expect(screen.getByText(/You approved this payroll in HR, so you cannot release it/)).toBeInTheDocument();
    // Declining to release is still open to them.
    expect(screen.getByRole('button', { name: 'Send back to HR' })).toBeEnabled();
  });

  it('warns that payouts are not set up and will not release', async () => {
    mountRun(runBase(makeRun(), false));
    expect(await screen.findByText(/RazorpayX payouts are not set up in the Tech portal/)).toBeInTheDocument();
    const release = await releaseButton();
    expect(release).toBeDisabled();
    expect(release).toHaveAccessibleDescription('Payouts are not set up, so this payroll cannot be released yet.');
  });

  it('gives a read-only seat neither decision', async () => {
    userContextControls.user = { user_id: 'user-analyst', roles: ['FINANCE_USER'] };
    mountRun(runBase());
    const release = await releaseButton();
    expect(release).toBeDisabled();
    expect(release).toHaveAccessibleDescription('Only a Finance Manager or Super Admin can release payroll.');
    expect(screen.getByRole('button', { name: 'Send back to HR' })).toBeDisabled();
  });

  it('lets another Finance Manager release, with no warning shown', async () => {
    mountRun(runBase());
    const release = await releaseButton();
    expect(release).toBeEnabled();
    expect(release).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
