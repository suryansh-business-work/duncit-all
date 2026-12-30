import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { shellAttendanceLabels, type PodAttendanceRow } from '@duncit/utils';

import { AttendanceOtpSheet } from '@/components/attendance/AttendanceOtpSheet';
import { RequestAttendanceOtpDocument, VerifyAttendanceOtpDocument } from '@/graphql/attendance';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const labels = shellAttendanceLabels((key) => key);

const row: PodAttendanceRow = {
  membership_id: 'm1',
  user_id: 'u1',
  ticket_id: 't1',
  ticket_code: 'TK1',
  name: 'Asha Rao',
  avatar_url: '',
  email: '',
  phone_extension: '+91',
  phone_number: '9876543210',
  seats: 1,
  attended: false,
  attended_at: null,
  marked_method: null,
  marked_by_name: '',
  verified_phone: '',
  companions: [],
  companions_required: 0,
};

let request: jest.Mock;
let verify: jest.Mock;
beforeEach(() => {
  request = jest.fn();
  verify = jest.fn().mockResolvedValue({ verifyPodAttendanceOtp: true });
  mockRequest.mockReset().mockImplementation((doc: unknown, vars: unknown) => {
    if (doc === RequestAttendanceOtpDocument) return request(vars);
    if (doc === VerifyAttendanceOtpDocument) return verify(vars);
    return Promise.resolve({});
  });
});

function setup(of: PodAttendanceRow | null = row) {
  const onClose = jest.fn();
  const onVerified = jest.fn();
  renderWithProviders(
    <AttendanceOtpSheet
      podId="p1"
      row={of}
      labels={labels}
      onClose={onClose}
      onVerified={onVerified}
    />,
  );
  return { onClose, onVerified };
}

const challenge = (test_code: string | null) => ({
  requestPodAttendanceOtp: {
    challenge_id: 'ch-1',
    expires_at: new Date(Date.now() + 300_000).toISOString(),
    resend_after_seconds: 60,
    test_code,
  },
});

describe('AttendanceOtpSheet', () => {
  it('shows nothing while no attendee is picked', () => {
    setup(null);
    expect(screen.queryByTestId('attendance-otp-sheet')).toBeNull();
  });

  it('sends a code, shows both clocks, and hands the proved challenge on', async () => {
    request.mockResolvedValue(challenge('482913'));
    const { onVerified } = setup();
    expect(screen.queryByTestId('field-code')).toBeNull();
    fireEvent.press(screen.getByTestId('attendance-otp-send'));
    await waitFor(() => expect(screen.getByTestId('field-code')).toBeOnTheScreen());
    expect(screen.getByText(labels.otpTestCode('482913'))).toBeOnTheScreen();
    expect(screen.getByTestId('otp-expiry')).toHaveTextContent(/^Code expires in (5:00|4:5\d)$/);
    expect(screen.getByText(/^Resend in (1:00|0:5\d)$/)).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('field-code'), '482913');
    fireEvent.press(screen.getByTestId('attendance-otp-verify'));
    await waitFor(() => expect(onVerified).toHaveBeenCalledWith('ch-1'));
    expect(verify).toHaveBeenCalledWith({ challenge_id: 'ch-1', otp: '482913' });
  });

  it('says why no code went out, and keeps a wrong code from passing', async () => {
    request.mockRejectedValueOnce(new Error('SMS is down'));
    const { onVerified, onClose } = setup();
    fireEvent.press(screen.getByTestId('attendance-otp-send'));
    await waitFor(() =>
      expect(screen.getByTestId('attendance-otp-error')).toHaveTextContent('SMS is down'),
    );
    request.mockResolvedValue(challenge(null));
    fireEvent.press(screen.getByTestId('attendance-otp-send'));
    await waitFor(() => expect(screen.getByTestId('field-code')).toBeOnTheScreen());
    verify.mockRejectedValue(new Error('Incorrect code'));
    fireEvent.changeText(screen.getByTestId('field-code'), '000000');
    fireEvent.press(screen.getByTestId('attendance-otp-verify'));
    await waitFor(() =>
      expect(screen.getByTestId('attendance-otp-error')).toHaveTextContent('Incorrect code'),
    );
    expect(onVerified).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('attendance-otp-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks for at least one way to send the code', async () => {
    setup();
    for (const label of [labels.otpMediumWhatsapp, labels.otpMediumSms]) {
      fireEvent.press(screen.getByTestId(`attendance-otp-medium-${label}`));
    }
    fireEvent.press(screen.getByTestId('attendance-otp-send'));
    expect(await screen.findByTestId('attendance-otp-mediums-error')).toBeOnTheScreen();
    expect(request).not.toHaveBeenCalled();
  });
});
