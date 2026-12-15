import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import RecordBankCheck from '../src/mui/RecordBankCheck';
import { RECORD_BANK_CHECK, REFRESH_RECORD_BANK_CHECK, START_RECORD_BANK_CHECK } from '../src/mui/recordCheck.queries';
import type { RecordBankCheck as Check } from '../src';

const variables = { source: 'HOST', record_id: 'rec1' };
const check = (over: Partial<Check> = {}): Check => ({
  source: 'HOST',
  record_id: 'rec1',
  can_check: true,
  status: 'NOT_VERIFIED',
  account_holder_name: 'Asha Rao',
  registered_name: '',
  destination_last4: '9012',
  failure_reason: '',
  checked_at: null,
  ...over,
});

const query = (over: Partial<Check> = {}): MockedResponse => ({
  request: { query: RECORD_BANK_CHECK, variables },
  result: { data: { recordBankCheck: { __typename: 'RecordBankCheck', ...check(over) } } },
});
const mutation = (doc: typeof START_RECORD_BANK_CHECK, field: string, over: Partial<Check> = {}, error?: string): MockedResponse => ({
  request: { query: doc, variables },
  result: error ? { errors: [{ message: error }] } : { data: { [field]: { __typename: 'RecordBankCheck', ...check(over) } } },
});
const start = (over?: Partial<Check>, error?: string) => mutation(START_RECORD_BANK_CHECK, 'startRecordBankCheck', over, error);
const refresh = (over?: Partial<Check>, error?: string) => mutation(REFRESH_RECORD_BANK_CHECK, 'refreshRecordBankCheck', over, error);

function setup(mocks: MockedResponse[], onChanged?: () => void) {
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <RecordBankCheck source="HOST" recordId="rec1" onChanged={onChanged} />
    </MockedProvider>,
  );
}

describe('RecordBankCheck', () => {
  it('renders nothing until the server has answered', () => {
    setup([query()]);
    expect(screen.queryByTestId('record-bank-check')).not.toBeInTheDocument();
  });

  it('offers the ₹1 check on a saved account, and shows it verified after the check', async () => {
    const onChanged = vi.fn();
    setup([query(), start({ status: 'IN_PROGRESS' }), query({ status: 'VERIFIED', registered_name: 'ASHA RAO' })], onChanged);
    expect(await screen.findByTestId('record-bank-check-status')).toHaveTextContent('Not verified');
    fireEvent.click(screen.getByRole('button', { name: 'Verify with ₹1' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Verified')).toBeInTheDocument();
    expect(screen.getByTestId('record-bank-check-name')).toHaveTextContent('Name at the bank: ASHA RAO');
    expect(screen.queryByRole('button', { name: 'Verify with ₹1' })).not.toBeInTheDocument();
  });

  it('asks the bank for the answer while a check is running, and hides the ₹1 button meanwhile', async () => {
    setup([query({ status: 'IN_PROGRESS' }), refresh({ status: 'IN_PROGRESS' }), query({ status: 'NAME_MISMATCH', failure_reason: 'The name at the bank differs.' })]);
    expect(await screen.findByText('Check in progress')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Verify with ₹1' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check status' }));
    expect(await screen.findByText('Name does not match')).toBeInTheDocument();
    expect(screen.getByText('The name at the bank differs.')).toBeInTheDocument();
  });

  it('says to save first, and offers no button, while the details are incomplete', async () => {
    setup([query({ can_check: false })]);
    expect(await screen.findByText('Save the record first, then the bank account can be checked with ₹1.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows what the server refused with, and does not report a change', async () => {
    const onChanged = vi.fn();
    setup([query(), start(undefined, 'This account is already verified.')], onChanged);
    fireEvent.click(await screen.findByRole('button', { name: 'Verify with ₹1' }));
    expect(await screen.findByText('This account is already verified.')).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('shows the failure reason when the bank refused the account', async () => {
    setup([query({ status: 'FAILED', failure_reason: 'The bank details were refused: Invalid IFSC' })]);
    expect(await screen.findByText('The bank details were refused: Invalid IFSC')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify with ₹1' })).toBeInTheDocument();
  });

  it('works without an onChanged callback, and says it is checking while the ₹1 is sent', async () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 40 }} mocks={[query(), start({ status: 'IN_PROGRESS' }), query({ status: 'IN_PROGRESS' })]}>
        <RecordBankCheck source="HOST" recordId="rec1" />
      </MockedProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Verify with ₹1' }));
    expect(await screen.findByRole('button', { name: 'Checking…' })).toBeDisabled();
    expect(await screen.findByText('Check in progress')).toBeInTheDocument();
  });
});
