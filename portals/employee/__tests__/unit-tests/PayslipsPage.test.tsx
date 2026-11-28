import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { downloadBase64File } from '@duncit/utils';
import PayslipsPage, { PayslipDetailPage } from '../../src/pages/payslips';
import { renderWithProviders } from '../testkit';
import {
  makePayslip,
  makePayslipSummary,
  myPayslipErrorMock,
  myPayslipMock,
  myPayslipPdfMock,
  myPayslipsErrorMock,
  myPayslipsMock,
} from '../mocks';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

// The browser download itself is the utility's job (and its own suite's); what
// this page owes is handing it the server's PDF under the right name.
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  downloadBase64File: vi.fn(),
}));

const renderList = (mocks: MockedResponse[]) =>
  renderWithProviders(<></>, {
    mocks,
    initialEntries: ['/payslips'],
    routes: (
      <>
        <Route path="/payslips" element={<PayslipsPage />} />
        <Route path="/payslips/:payslipId" element={<div>PAYSLIP DETAIL</div>} />
      </>
    ),
  });

const renderDetail = (mocks: MockedResponse[]) =>
  renderWithProviders(<></>, {
    mocks,
    initialEntries: ['/payslips/ps-11'],
    routes: <Route path="/payslips/:payslipId" element={<PayslipDetailPage />} />,
  });

afterEach(() => {
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
  vi.mocked(downloadBase64File).mockClear();
});

describe('PayslipsPage', () => {
  it('shows one card per month with its net pay, status and pay date, and opens the payslip', async () => {
    renderList([
      myPayslipsMock([
        makePayslipSummary(),
        makePayslipSummary({ id: 'ps-10', month: '2026-10', net: 70000, status: 'ON_HOLD', pay_on: null }),
      ]),
    ]);
    const november = await screen.findByTestId('payslip-card-ps-11');
    expect(within(november).getByText('November 2026')).toBeInTheDocument();
    expect(within(november).getByText('₹84,250.50')).toBeInTheDocument();
    expect(within(november).getByText('Paid')).toBeInTheDocument();
    expect(within(november).getByText(/^Pay date:/)).toBeInTheDocument();

    const october = screen.getByTestId('payslip-card-ps-10');
    expect(within(october).getByText('On hold')).toBeInTheDocument();
    expect(within(october).getByText('₹70,000.00')).toBeInTheDocument();
    expect(within(october).queryByText(/^Pay date:/)).not.toBeInTheDocument();

    fireEvent.click(november);
    expect(await screen.findByText('PAYSLIP DETAIL')).toBeInTheDocument();
  });

  it('explains that payslips appear once Finance releases a month', async () => {
    renderList([myPayslipsMock([])]);
    expect(await screen.findByTestId('payslips-empty')).toHaveTextContent('No payslips yet');
  });

  it('says so when the payslips cannot be loaded', async () => {
    renderList([myPayslipsErrorMock()]);
    expect(await screen.findByText('Could not load your payslips. Try again.')).toBeInTheDocument();
  });
});

describe('PayslipDetailPage', () => {
  it('lays out every line: prorated earnings, target pay, deductions, adjustments and employer contributions', async () => {
    renderDetail([myPayslipMock(makePayslip())]);
    expect(await screen.findByText('Payslip for November 2026')).toBeInTheDocument();

    const earnings = screen.getByTestId('payslip-earnings');
    expect(within(earnings).getByText('₹46,666.67')).toBeInTheDocument();
    expect(within(earnings).getByText('Monthly amount ₹50,000.00')).toBeInTheDocument();
    // HRA was paid in full, so it carries no monthly figure under it.
    expect(within(earnings).getAllByText(/^Monthly amount/)).toHaveLength(1);

    expect(within(screen.getByTestId('payslip-variable')).getByText('October 2026 target, 80% achieved')).toBeInTheDocument();
    expect(within(screen.getByTestId('payslip-deductions')).getByText('Provident fund')).toBeInTheDocument();
    expect(within(screen.getByTestId('payslip-adjustments')).getByText('Earning · Approved by HR')).toBeInTheDocument();
    const employer = screen.getByTestId('payslip-employer');
    expect(within(employer).getByText('Total employer contributions')).toBeInTheDocument();
  });

  it('sums the month up and shows where the money went', async () => {
    renderDetail([myPayslipMock(makePayslip())]);
    const summary = await screen.findByTestId('payslip-summary');
    expect(within(summary).getByText('₹76,666.67')).toBeInTheDocument();
    expect(within(summary).getByText('₹84,250.50')).toBeInTheDocument();
    expect(within(summary).getByText('28 of 30')).toBeInTheDocument();
    expect(within(summary).getByText('2')).toBeInTheDocument();
    const payment = screen.getByTestId('payslip-payment');
    expect(within(payment).getByText('Account ending 9012')).toBeInTheDocument();
    expect(within(payment).getByText('UTR123456')).toBeInTheDocument();
  });

  it('says "Not yet" for a salary still waiting for its pay day, and hides empty sections', async () => {
    renderDetail([
      myPayslipMock(makePayslip({ status: 'SCHEDULED', paid_at: null, reference: null, bank_last4: null, pay_on: null, variable: [], adjustments: [] })),
    ]);
    const payment = await screen.findByTestId('payslip-payment');
    expect(within(payment).getAllByText('Not yet')).toHaveLength(4);
    expect(screen.getByText('Scheduled')).toBeInTheDocument();
    expect(screen.queryByTestId('payslip-variable')).not.toBeInTheDocument();
    expect(screen.queryByTestId('payslip-adjustments')).not.toBeInTheDocument();
  });

  it('downloads the server’s PDF as payslip-YYYY-MM.pdf', async () => {
    renderDetail([myPayslipMock(makePayslip()), myPayslipPdfMock('JVBERi0xLjQK')]);
    fireEvent.click(await screen.findByTestId('payslip-download'));
    await waitFor(() => expect(downloadBase64File).toHaveBeenCalledWith('JVBERi0xLjQK', 'payslip-2026-11.pdf', 'application/pdf'));
    expect(notifySuccess).toHaveBeenCalledWith('Payslip downloaded');
  });

  it('tells the employee when the PDF comes back empty, and saves nothing', async () => {
    renderDetail([myPayslipMock(makePayslip()), myPayslipPdfMock('')]);
    fireEvent.click(await screen.findByTestId('payslip-download'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Could not download the payslip. Try again.'));
    expect(downloadBase64File).not.toHaveBeenCalled();
  });

  it('shows an error when the payslip is not the employee’s or does not exist', async () => {
    renderDetail([myPayslipErrorMock()]);
    expect(await screen.findByText('Could not load this payslip.')).toBeInTheDocument();
  });
});
