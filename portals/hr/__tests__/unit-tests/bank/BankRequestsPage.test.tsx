import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import BankRequestsPage from '../../../src/pages/bank-requests/BankRequestsPage';
import { renderWithProviders } from '../../testkit';
import { bankDetailMock, bankRequestDetail, bankRequestRecord, bankRequestsTableMock, decideBankMock } from '../../mocks';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));

describe('BankRequestsPage', () => {
  it('lists the changes with the new account masked, and approving one from its dialog repaints its row', async () => {
    const request = bankRequestRecord();
    const detail = bankRequestDetail(request);
    const approved = vi.fn(() => ({ data: { decideHrBankChangeRequest: { ...request, status: 'APPROVED', decided_by: 'Asha Iyer' } } }));
    const noBankName = bankRequestRecord({ id: 'br2', employee_name: 'Ravi Menon', employee_code: 'EMP-0002', bank_name: null });
    renderWithProviders(<BankRequestsPage />, {
      mocks: [
        bankRequestsTableMock([request, noBankName]),
        bankDetailMock(detail, () => ({ data: { hrBankChangeRequest: detail } })),
        decideBankMock({ id: 'br1', approve: true, note: null }, approved),
      ],
    });
    const row = await screen.findByRole('row', { name: /Meera Nair/ });
    expect(within(screen.getByRole('row', { name: /Ravi Menon/ })).getByText('—')).toBeInTheDocument();
    expect(within(row).getByText('XXXXXX4321')).toBeInTheDocument();
    expect(within(row).queryByText('50100987654321')).not.toBeInTheDocument();
    expect(within(row).getByText('Waiting for HR')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'open br1' }));
    fireEvent.click(await screen.findByTestId('hr-bank-request-approve'));
    fireEvent.click(await screen.findByTestId('hr-bank-approve-form-submit'));
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(screen.getByRole('row', { name: /Meera Nair/, hidden: true })).getByText('Approved')).toBeInTheDocument());
  });

  it('says so when nobody has asked for a change', async () => {
    renderWithProviders(<BankRequestsPage />, { mocks: [bankRequestsTableMock([])] });
    expect(await screen.findByText('No salary-account changes have been asked for.')).toBeInTheDocument();
  });
});
