import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import BankRequestDialog from '../../../src/pages/bank-requests/BankRequestDialog';
import type { BankRequestDetail } from '../../../src/pages/bank-requests/queries';
import { flush, renderWithProviders } from '../../testkit';
import { bankDetailMock, bankRequestDetail, bankRequestRecord, collectToasts, decideBankMock, refusal } from '../../mocks';

const answer = (detail: BankRequestDetail) => vi.fn(() => ({ data: { hrBankChangeRequest: detail } }));

describe('BankRequestDialog', () => {
  it('reads nothing while closed: the full number and proof are fetched only when HR opens the change', async () => {
    const detail = bankRequestDetail();
    const read = answer(detail);
    /** The page around the dialog: closed until a row is opened. */
    function Opener() {
      const [openId, setOpenId] = useState<string | null>(null);
      return (
        <>
          <button type="button" onClick={() => setOpenId('br1')}>
            open
          </button>
          <BankRequestDialog requestId={openId} onClose={() => setOpenId(null)} onChanged={vi.fn()} />
        </>
      );
    }
    renderWithProviders(<Opener />, { mocks: [bankDetailMock(detail, read)] });
    await flush();
    expect(read).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'open' }));
    expect(await screen.findByTestId('hr-bank-full-number')).toHaveTextContent('50100987654321');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('shows the account asked for beside the one on record, and an image proof with its expiry', async () => {
    const detail = bankRequestDetail();
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={vi.fn()} />, { mocks: [bankDetailMock(detail, answer(detail))] });
    expect(await screen.findByTestId('hr-bank-current-account')).toHaveTextContent('XXXXXX1111');
    expect(screen.getByTestId('hr-bank-new-account')).toHaveTextContent('HDFC0001234');
    expect(screen.getByRole('img', { name: 'Bank proof uploaded by Meera Nair' })).toHaveAttribute('src', detail.proof_url);
    expect(screen.getByTestId('hr-bank-proof')).toHaveTextContent('expires');
  });

  it('opens a PDF proof in a new tab instead of showing it', async () => {
    const detail = bankRequestDetail(bankRequestRecord({ proof_kind: 'PDF' }));
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={vi.fn()} />, { mocks: [bankDetailMock(detail, answer(detail))] });
    const link = await screen.findByTestId('hr-bank-proof-pdf');
    expect(link).toHaveAttribute('href', detail.proof_url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('declines only with a reason, then hands the declined change back and closes', async () => {
    const detail = bankRequestDetail();
    const declined = vi.fn(() => ({ data: { decideHrBankChangeRequest: { ...detail.request, status: 'REJECTED', decision_note: 'Name does not match' } } }));
    const onChanged = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={onClose} onChanged={onChanged} />, {
      mocks: [bankDetailMock(detail, answer(detail)), decideBankMock({ id: 'br1', approve: false, note: 'Name does not match' }, declined)],
    });
    fireEvent.click(await screen.findByTestId('hr-bank-request-decline'));
    fireEvent.click(await screen.findByTestId('hr-bank-decline-form-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(declined).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('hr-bank-decline-form-note'), { target: { value: 'Name does not match' } });
    fireEvent.click(screen.getByTestId('hr-bank-decline-form-submit'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ id: 'br1', status: 'REJECTED' })));
    expect(onClose).toHaveBeenCalled();
  });

  it('approves without a note', async () => {
    const detail = bankRequestDetail();
    const approved = vi.fn(() => ({ data: { decideHrBankChangeRequest: { ...detail.request, status: 'APPROVED' } } }));
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={vi.fn()} />, {
      mocks: [bankDetailMock(detail, answer(detail)), decideBankMock({ id: 'br1', approve: true, note: null }, approved)],
    });
    fireEvent.click(await screen.findByTestId('hr-bank-request-approve'));
    fireEvent.click(await screen.findByTestId('hr-bank-approve-form-submit'));
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1));
  });

  it('offers no decision on a change that is already decided, and shows who decided it and why', async () => {
    const detail = bankRequestDetail(bankRequestRecord({ status: 'REJECTED', decided_by: 'Asha Iyer', decided_at: '2026-11-27T12:00:00.000Z', decision_note: 'Name does not match' }));
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={vi.fn()} />, { mocks: [bankDetailMock(detail, answer(detail))] });
    expect(await screen.findByTestId('hr-bank-decision')).toHaveTextContent('Decided by Asha Iyer');
    expect(screen.getByTestId('hr-bank-decision')).toHaveTextContent('Name does not match');
    expect(screen.queryByTestId('hr-bank-request-approve')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hr-bank-request-decline')).not.toBeInTheDocument();
  });

  it('says when there is no salary account on record yet, and leaves out an empty bank name and note', async () => {
    const request = bankRequestRecord({ bank_name: null, note: null, decided_by: 'Asha Iyer', decided_at: null, decision_note: null, status: 'APPROVED' });
    const detail = { ...bankRequestDetail(request), current: null };
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={vi.fn()} />, { mocks: [bankDetailMock(detail, answer(detail))] });
    expect(await screen.findByTestId('hr-bank-current-account')).toHaveTextContent('No salary account on record yet.');
    expect(screen.getByTestId('hr-bank-new-account')).toHaveTextContent('—');
    expect(screen.queryByText('Employee’s note')).not.toBeInTheDocument();
    expect(screen.getByTestId('hr-bank-decision')).toHaveTextContent('Decided by Asha Iyer.');
  });

  it('shows the current account’s blanks as dashes', async () => {
    const detail = bankRequestDetail();
    const blanks = { ...detail, current: { __typename: 'HrBankSummary', account_holder_name: null, account_number_masked: 'XXXXXX1111', ifsc: null, bank_name: null } } as BankRequestDetail;
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={vi.fn()} />, { mocks: [bankDetailMock(blanks, answer(blanks))] });
    const current = await screen.findByTestId('hr-bank-current-account');
    expect(within(current).getAllByText('—')).toHaveLength(3);
  });

  it('says why the server refused a decision, and keeps the change open', async () => {
    const notices = collectToasts();
    notices.start();
    const message = 'You cannot decide your own salary account change';
    const detail = bankRequestDetail();
    const onChanged = vi.fn();
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={onChanged} />, {
      mocks: [bankDetailMock(detail, answer(detail)), decideBankMock({ id: 'br1', approve: false, note: 'Blurred proof' }, refusal(message, 'FORBIDDEN'))],
    });
    fireEvent.click(await screen.findByTestId('hr-bank-request-decline'));
    fireEvent.change(await screen.findByTestId('hr-bank-decline-form-note'), { target: { value: 'Blurred proof' } });
    fireEvent.click(screen.getByTestId('hr-bank-decline-form-submit'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    notices.stop();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('says so when the change cannot be loaded', async () => {
    renderWithProviders(<BankRequestDialog requestId="br1" onClose={vi.fn()} onChanged={vi.fn()} />, { mocks: [] });
    expect(await screen.findByText('This change could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Salary-account change' })).toBeInTheDocument();
  });
});
