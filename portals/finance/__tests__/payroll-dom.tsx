import { expect } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { PayrollRunDetailPage } from '../src/pages/finance';
import { renderWithProviders } from './testkit';
import { RUN_ID, historyMock, makeEvent, makeRun, runMock, settingsMock } from './mocks/payroll.mock';
import type { PayrollRunDetail } from '../src/pages/finance/payroll-page/queries';

/**
 * DOM helpers for the Payroll run suites: mount one run's page (with the list
 * behind it for the Back button) and reach its release dialog and salary rows.
 */
export const mountRun = (mocks: MockedResponse[]) =>
  renderWithProviders(<PayrollRunDetailPage />, {
    path: '/payroll/:runId',
    entry: `/payroll/${RUN_ID}`,
    mocks,
    extra: <Route path="/payroll" element={<div data-testid="list-probe">list</div>} />,
  });

/** The run, whether payouts are set up, and its history — what every run page reads. */
export const runBase = (run: PayrollRunDetail = makeRun(), configured = true, events = [makeEvent()]): MockedResponse[] => [
  runMock(run),
  settingsMock(configured),
  historyMock(events),
];

export const releaseButton = () => screen.findByRole('button', { name: 'Release payroll' });

export const openRelease = async () => {
  fireEvent.click(await releaseButton());
  return screen.findByRole('dialog', { name: 'Release payroll for November 2026' });
};

/** A local-noon time, so the picked day is the same calendar day in every zone the suite runs in. */
export const pickPayDate = (day: string) =>
  fireEvent.change(screen.getByLabelText('Pay date'), { target: { value: `${day}T12:00:00` } });

/** Opens Release, waits for the figures, reviews and returns the confirmation step. */
export const toConfirmation = async (net = '₹1,80,000.00') => {
  const dialog = await openRelease();
  await within(dialog).findByText(net);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Review release' }));
  return screen.findByRole('dialog', { name: 'Release and pay November 2026?' });
};

/** The salary row naming `name`, once all `count` rows are on screen. */
export const rowOf = async (name: string, count: number) => {
  await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(count));
  return screen.getAllByTestId('table-row').find((row) => within(row).queryByText(name)) as HTMLElement;
};
