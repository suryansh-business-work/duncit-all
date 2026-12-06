/**
 * Aadhaar by OTP: the number asks UIDAI (through the active vendor) for an OTP,
 * the OTP answers at once, and the manual card upload stays one tap away.
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@duncit/media-picker', () => ({
  useImagekitBase64Upload: () => ({ upload: vi.fn(), uploading: false }),
}));

vi.mock('@duncit/ai-monitoring/mui', () => ({
  AiMonitoringChip: () => <span>AI Monitoring</span>,
}));

const { default: AadhaarOtpCard } = await import('../src/mui/AadhaarOtpCard');
const { REQUEST_AADHAAR_OTP, VERIFY_AADHAAR_OTP } = await import('../src/mui/queries');
type Verification = import('../src').Verification;

const row = (over: Partial<Verification> = {}): Verification => ({
  type: 'AADHAAR',
  status: 'NOT_SUBMITTED',
  document_url: null,
  reject_reason: null,
  address: null,
  ...over,
});

const requestMock: MockedResponse = {
  request: { query: REQUEST_AADHAAR_OTP, variables: { aadhaar_number: '499118665246' } },
  result: { data: { requestAadhaarOtp: { aadhaar_last4: '5246', expires_in_seconds: 600 } } },
};

const verifyMock: MockedResponse = {
  request: { query: VERIFY_AADHAAR_OTP, variables: { otp: '123456' } },
  result: { data: { verifyAadhaarOtp: { type: 'AADHAAR', status: 'APPROVED' } } },
};

function setup(item: Verification, mocks: MockedResponse[]) {
  const onChanged = vi.fn();
  const onError = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <AadhaarOtpCard item={item} onChanged={onChanged} onError={onError} />
    </MockedProvider>,
  );
  return { onChanged, onError };
}

const typeNumber = (value: string) => fireEvent.change(screen.getByTestId('verification-aadhaar-otp-number'), { target: { value } });
const typeOtp = (value: string) => fireEvent.change(screen.getByTestId('verification-aadhaar-otp'), { target: { value } });

async function sendOtp() {
  typeNumber('4991 1866 5246');
  fireEvent.click(screen.getByTestId('verification-aadhaar-send-otp'));
  return screen.findByTestId('verification-aadhaar-otp-sent');
}

beforeEach(() => vi.clearAllMocks());

describe('AadhaarOtpCard', () => {
  it('sends the digits, shows where the OTP went, then verifies the OTP', async () => {
    const { onChanged, onError } = setup(row(), [requestMock, verifyMock]);
    expect(screen.getByText('We send an OTP to the mobile number linked with your Aadhaar. Only the last four digits are kept.')).toBeInTheDocument();

    expect(await sendOtp()).toHaveTextContent('OTP sent to the mobile number linked with Aadhaar XXXX XXXX 5246');
    typeOtp(' 123456 ');
    fireEvent.click(screen.getByTestId('verification-aadhaar-verify-otp'));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onError).not.toHaveBeenCalled();
    expect(screen.getByTestId('verification-aadhaar-otp-number-step')).toBeInTheDocument();
  });

  it('names a wrong Aadhaar on the field and asks for no OTP', async () => {
    const { onError } = setup(row(), []);
    typeNumber('2341 2341 2345');
    fireEvent.click(screen.getByTestId('verification-aadhaar-send-otp'));

    expect(await screen.findByText('Enter the 12-digit Aadhaar number exactly as printed on the card')).toBeInTheDocument();
    expect(screen.queryByTestId('verification-aadhaar-otp-step')).not.toBeInTheDocument();
    expect(onError).not.toHaveBeenCalled();
  });

  it('asks for the OTP, then for six digits, before verifying', async () => {
    const { onChanged } = setup(row(), [requestMock]);
    await sendOtp();

    fireEvent.click(screen.getByTestId('verification-aadhaar-verify-otp'));
    expect(await screen.findByText('Enter the OTP')).toBeInTheDocument();

    typeOtp('12345');
    fireEvent.click(screen.getByTestId('verification-aadhaar-verify-otp'));
    expect(await screen.findByText('Enter the 6-digit OTP')).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('passes a refused OTP request to the host and stays on the number', async () => {
    const refused: MockedResponse = { ...requestMock, error: new Error('Daily limit reached') };
    const { onError } = setup(row(), [refused]);
    typeNumber('4991 1866 5246');
    fireEvent.click(screen.getByTestId('verification-aadhaar-send-otp'));

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Daily limit reached'));
    expect(screen.getByTestId('verification-aadhaar-otp-number-step')).toBeInTheDocument();
  });

  it('keeps the OTP step after a wrong OTP so it can be typed again', async () => {
    const wrong: MockedResponse = { ...verifyMock, error: new Error('That OTP is not right') };
    const { onChanged, onError } = setup(row(), [requestMock, wrong]);
    await sendOtp();
    typeOtp('123456');
    fireEvent.click(screen.getByTestId('verification-aadhaar-verify-otp'));

    await waitFor(() => expect(onError).toHaveBeenCalledWith('That OTP is not right'));
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId('verification-aadhaar-otp-step')).toBeInTheDocument();
  });

  it('falls back to the localized message when the failure has none', async () => {
    const odd: MockedResponse = { ...requestMock, result: undefined, error: new Error('') };
    const { onError } = setup(row(), [odd]);
    typeNumber('4991 1866 5246');
    fireEvent.click(screen.getByTestId('verification-aadhaar-send-otp'));

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Could not verify. Please try again.'));
  });

  it('goes back to the number from the OTP step', async () => {
    setup(row(), [requestMock]);
    await sendOtp();
    fireEvent.click(screen.getByTestId('verification-aadhaar-change-number'));
    expect(screen.getByTestId('verification-aadhaar-otp-number-step')).toBeInTheDocument();
  });

  it('switches to the card upload and back', () => {
    setup(row(), []);
    fireEvent.click(screen.getByTestId('verification-aadhaar-use-card'));
    expect(screen.getByTestId('verification-aadhaar-choose')).toBeInTheDocument();
    expect(screen.queryByTestId('verification-aadhaar-send-otp')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('verification-aadhaar-use-otp'));
    expect(screen.getByTestId('verification-aadhaar-send-otp')).toBeInTheDocument();
  });

  it('shows the last four on file and no form once approved', () => {
    setup(row({ status: 'APPROVED', aadhaar_last4: '5246' }), []);
    expect(screen.getByTestId('verification-aadhaar-on-file')).toHaveTextContent('Aadhaar on file: XXXX XXXX 5246');
    expect(screen.queryByTestId('verification-aadhaar-otp-number')).not.toBeInTheDocument();
  });

  it('keeps the OTP form under a rejected Aadhaar', () => {
    setup(row({ status: 'REJECTED', aadhaar_last4: '5246', reject_reason: 'Name differs' }), []);
    expect(screen.getByTestId('verification-aadhaar-on-file')).toBeInTheDocument();
    expect(screen.getByTestId('verification-aadhaar-otp-number')).toBeInTheDocument();
    expect(screen.getByText('Name differs')).toBeInTheDocument();
  });
});
