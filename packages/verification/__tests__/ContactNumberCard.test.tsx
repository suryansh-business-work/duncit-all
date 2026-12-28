/**
 * PHONE and WHATSAPP: a code goes to the number already on the account (SMS for
 * the phone, WhatsApp for the WhatsApp number), and typing it back proves it.
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ContactNumberCard from '../src/mui/ContactNumberCard';
import { CONFIRM_NUMBER_VERIFICATION_OTP, REQUEST_NUMBER_VERIFICATION_OTP } from '../src/mui/queries';
import type { ContactField, Verification } from '../src';

type ContactRow = Verification & { type: ContactField };

const row = (over: Partial<ContactRow> = {}): ContactRow => ({
  type: 'PHONE',
  status: 'NOT_SUBMITTED',
  document_url: null,
  reject_reason: null,
  address: null,
  contact_number: '+91 ••••••3210',
  ...over,
});

const requestMock = (field: ContactField, test_code: string | null = null, resend_after_seconds = 30): MockedResponse => ({
  request: { query: REQUEST_NUMBER_VERIFICATION_OTP, variables: { field } },
  result: {
    data: {
      requestMyNumberVerificationOtp: { expires_at: '2026-12-07T10:10:00.000Z', resend_after_seconds, test_code },
    },
  },
});

const confirmMock = (field: ContactField, otp: string, error?: string): MockedResponse => ({
  request: { query: CONFIRM_NUMBER_VERIFICATION_OTP, variables: { field, otp } },
  result: error
    ? { errors: [{ message: error }] }
    : { data: { confirmMyNumberVerificationOtp: { type: field, status: 'VERIFIED_BY_APP' } } },
});

function setup(item: ContactRow, mocks: MockedResponse[]) {
  const onChanged = vi.fn();
  const onError = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <ContactNumberCard item={item} onChanged={onChanged} onError={onError} />
    </MockedProvider>,
  );
  return { onChanged, onError };
}

const typeOtp = (prefix: string, value: string) => fireEvent.change(screen.getByTestId(`${prefix}-otp`), { target: { value } });

beforeEach(() => vi.clearAllMocks());

describe('ContactNumberCard', () => {
  it('texts a code to the phone on file, then verifies it', async () => {
    const { onChanged, onError } = setup(row(), [requestMock('PHONE'), confirmMock('PHONE', '123456')]);
    expect(screen.getByTestId('verification-phone-on-file')).toHaveTextContent('Number on file: +91 ••••••3210');
    expect(screen.getByText('We text a code to this number to confirm it is yours.')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('verification-phone-send-code'));
    expect(await screen.findByTestId('verification-phone-otp-sent')).toHaveTextContent('Code sent by SMS to +91 ••••••3210');
    expect(screen.queryByTestId('verification-phone-test-code')).not.toBeInTheDocument();

    typeOtp('verification-phone', ' 123456 ');
    fireEvent.click(screen.getByTestId('verification-phone-verify-otp'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onError).not.toHaveBeenCalled();
    expect(screen.getByTestId('verification-phone-send-code')).toBeInTheDocument();
  });

  it('sends the WhatsApp code on WhatsApp, and shows the test code while no provider carries it', async () => {
    setup(row({ type: 'WHATSAPP' }), [requestMock('WHATSAPP', '654321')]);
    expect(screen.getByText('We send a code on WhatsApp to this number to confirm it is yours.')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('verification-whatsapp-send-code'));
    expect(await screen.findByTestId('verification-whatsapp-otp-sent')).toHaveTextContent('Code sent on WhatsApp to +91 ••••••3210');
    expect(screen.getByTestId('verification-whatsapp-test-code')).toHaveTextContent(
      'Test code (no SMS or WhatsApp provider is set up yet): 654321',
    );
  });

  it('refuses a code that is not six digits before asking the server', async () => {
    const { onChanged, onError } = setup(row(), [requestMock('PHONE')]);
    fireEvent.click(screen.getByTestId('verification-phone-send-code'));
    await screen.findByTestId('verification-phone-otp-sent');

    fireEvent.click(screen.getByTestId('verification-phone-verify-otp'));
    expect(await screen.findByText('Enter the OTP')).toBeInTheDocument();
    typeOtp('verification-phone', '12ab');
    fireEvent.click(screen.getByTestId('verification-phone-verify-otp'));
    expect(await screen.findByText('Enter the 6-digit OTP')).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('passes a wrong code’s reason up and stays on the code step', async () => {
    const { onChanged, onError } = setup(row(), [requestMock('PHONE'), confirmMock('PHONE', '111111', 'That code is not right')]);
    fireEvent.click(screen.getByTestId('verification-phone-send-code'));
    await screen.findByTestId('verification-phone-otp-sent');
    typeOtp('verification-phone', '111111');
    fireEvent.click(screen.getByTestId('verification-phone-verify-otp'));

    await waitFor(() => expect(onError).toHaveBeenCalledWith('That code is not right'));
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId('verification-phone-otp-step')).toBeInTheDocument();
  });

  it('says why when the code could not be sent, with the local copy for a bare failure', async () => {
    const { onError } = setup(row(), [{ request: { query: REQUEST_NUMBER_VERIFICATION_OTP, variables: { field: 'PHONE' } }, error: new Error('') }]);
    fireEvent.click(screen.getByTestId('verification-phone-send-code'));
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Could not verify the number. Please try again.'));
    expect(screen.queryByTestId('verification-phone-otp-step')).not.toBeInTheDocument();
  });

  it('opens the code box when a code is already out, and still says why no new one went', async () => {
    const { onError } = setup(row(), [
      {
        request: { query: REQUEST_NUMBER_VERIFICATION_OTP, variables: { field: 'PHONE' } },
        result: { errors: [{ message: 'Please wait', extensions: { retry_after_seconds: 45 } }] },
      },
    ]);
    fireEvent.click(screen.getByTestId('verification-phone-send-code'));
    expect(await screen.findByTestId('verification-phone-otp-step')).toBeInTheDocument();
    expect(onError).toHaveBeenCalledWith('Please wait');
  });

  it('goes back to send a new code', async () => {
    setup(row(), [requestMock('PHONE', null, 0)]);
    fireEvent.click(screen.getByTestId('verification-phone-send-code'));
    await screen.findByTestId('verification-phone-otp-sent');
    fireEvent.click(screen.getByTestId('verification-phone-change-number'));
    expect(screen.getByTestId('verification-phone-send-code')).toBeEnabled();
    expect(screen.getByText('Send code')).toBeInTheDocument();
  });

  it('counts the code down, and holds the next one for the wait the server names', async () => {
    setup(row(), [requestMock('PHONE', null, 60)]);
    fireEvent.click(screen.getByTestId('verification-phone-send-code'));
    await screen.findByTestId('verification-phone-otp-sent');
    expect(screen.getByRole('timer')).toHaveTextContent(/^Code expires in /);
    fireEvent.click(screen.getByTestId('verification-phone-change-number'));
    expect(screen.getByTestId('verification-phone-send-code')).toBeDisabled();
    expect(screen.getByTestId('verification-phone-send-code')).toHaveTextContent(/^Resend in (1:00|0:5\d)$/);
  });

  it('asks for a number in the profile when the account has none', () => {
    setup(row({ contact_number: null }), []);
    expect(screen.getByTestId('verification-phone-missing')).toHaveTextContent('Add your phone number in your profile, then verify it here.');
    expect(screen.queryByTestId('verification-phone-send-code')).not.toBeInTheDocument();
  });

  it('shows a verified number and offers nothing more', () => {
    setup(row({ type: 'WHATSAPP', status: 'VERIFIED_BY_APP' }), []);
    expect(screen.getByTestId('verification-whatsapp-on-file')).toHaveTextContent('Number on file: +91 ••••••3210');
    expect(screen.queryByTestId('verification-whatsapp-send-code')).not.toBeInTheDocument();
    expect(screen.getByTestId('verification-WHATSAPP')).toHaveAttribute('data-state', 'verified');
  });
});
