/**
 * Finance › Payroll, the runs list: it opens on the runs HR approved and
 * Finance has not released, shows each run's month, status, size, money and
 * pay dates, and a row opens the run.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { PayrollRunsPage } from '../../src/pages/finance';
import { resetTableControls, tableControls } from './mocks/table';
import { renderWithProviders } from '../testkit';
import { makeRunRow } from '../mocks/payroll.mock';

const approved = makeRunRow();
const released = makeRunRow({ id: 'run-2026-10', month: '2026-10', status: 'RELEASED', pay_on: '2026-10-31', scheduled_pay_date: '2026-10-31' });

const mount = (entry = '/payroll') =>
  renderWithProviders(<PayrollRunsPage />, {
    path: '/payroll',
    entry,
    extra: <Route path="/payroll/:runId" element={<div data-testid="run-probe">run</div>} />,
  });

beforeEach(() => {
  resetTableControls();
});

describe('PayrollRunsPage', () => {
  it('opens on the runs waiting for release', () => {
    mount();
    expect(screen.getByRole('heading', { name: 'Payroll' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Waiting for release' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Released' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tab', { name: 'Paid' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'All' })).toBeInTheDocument();
  });

  it('says nothing is waiting when no approved run is left', async () => {
    mount();
    expect(await screen.findByText('No payroll is waiting for release.')).toBeInTheDocument();
  });

  it('keeps the chosen tab in the address, with its own empty wording', async () => {
    mount('/payroll?selectedtab=all');
    expect(screen.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('No payroll matches this view.')).toBeInTheDocument();
  });

  it('shows each run’s month, status, employees, net pay and pay dates', async () => {
    tableControls.rowsByKey = { hrPayrollRunsTable: [approved, released] };
    mount('/payroll?selectedtab=all');
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    const [first, second] = screen.getAllByTestId('table-row');

    expect(within(first).getByTestId('cell-month')).toHaveTextContent('November 2026');
    expect(within(first).getByTestId('cell-status')).toHaveTextContent('Approved by HR');
    expect(within(first).getByTestId('cell-employees')).toHaveTextContent('3');
    expect(within(first).getByTestId('cell-net')).toHaveTextContent('₹2,70,000.00');
    expect(within(first).getByTestId('cell-scheduled_pay_date')).toHaveTextContent('30 Nov 2026');
    // Not released yet, so there is no pay date of Finance's own.
    expect(within(first).getByTestId('cell-pay_on')).toHaveTextContent('—');

    expect(within(second).getByTestId('cell-status')).toHaveTextContent('Released');
    expect(within(second).getByTestId('cell-pay_on')).toHaveTextContent('31 Oct 2026');
  });

  it('opens the run a row stands for', async () => {
    tableControls.rowsByKey = { hrPayrollRunsTable: [approved] };
    mount();
    fireEvent.click(await screen.findByTestId('row-open'));
    expect(screen.getByTestId('run-probe')).toBeInTheDocument();
  });

  it('switches tabs from the strip', () => {
    mount();
    fireEvent.click(screen.getByRole('tab', { name: 'Paid' }));
    expect(screen.getByRole('tab', { name: 'Paid' })).toHaveAttribute('aria-selected', 'true');
  });
});
