import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ChangeContactSheet } from '@/components/contact-change/ChangeContactSheet';
import {
  MobileConfirmContactPhoneChangeDocument,
  MobileConfirmEmailChangeDocument,
  MobileRequestContactPhoneChangeOtpDocument,
  MobileRequestEmailChangeOtpDocument,
  MobileSetContactPhoneNumberDocument,
} from '@/graphql/account';
import { graphqlRequest } from '@/services/graphql.client';
import { useFeatureFlagsStore } from '@/stores/feature-flags.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
// The as-you-type availability ask is its own hook; here the number is simply free.
jest.mock('@/hooks/useSignupContactCheck', () => ({ useSignupPhoneCheck: () => 'IDLE' }));

const mockRequest = graphqlRequest as jest.Mock;
const snapshot = {
  email: 'old@duncit.com',
  phone_extension: '+91',
  phone_number: '9000000001',
  whatsapp_extension: '+91',
  whatsapp_number: '9000000003',
};
const NEW_EMAIL = 'new@duncit.com';
const SENT = { ok: true, dev_otp: '654321', expires_at: null, resend_after_seconds: 0 };
const TOO_SOON = Object.assign(new Error('Please wait'), {
  extensions: { retry_after_seconds: 45 },
});

let answers: Map<unknown, jest.Mock>;
const serve = (doc: unknown, answer: unknown) => {
  const mock = jest.fn().mockResolvedValue(answer);
  answers.set(doc, mock);
  return mock;
};

beforeEach(() => {
  answers = new Map();
  mockRequest.mockReset().mockImplementation((doc: unknown, vars: unknown) => {
    const answer = answers.get(doc);
    return answer ? answer(vars) : Promise.resolve({});
  });
  useFeatureFlagsStore.setState({ data: { publicFeatureFlags: [] } } as never);
});

function setup(channel: 'EMAIL' | 'PHONE' | 'WHATSAPP' | null) {
  const onClose = jest.fn();
  const onSaved = jest.fn();
  renderWithProviders(
    <ChangeContactSheet
      channel={channel}
      snapshot={snapshot}
      onClose={onClose}
      onSaved={onSaved}
    />,
  );
  return { onClose, onSaved };
}

const isDisabled = (testID: string) => screen.getByTestId(testID).props['aria-disabled'] === true;

async function send(field: string, value: string) {
  fireEvent.changeText(screen.getByTestId(field), value);
  await waitFor(() => expect(isDisabled('contact-change-send')).toBe(false));
  fireEvent.press(screen.getByTestId('contact-change-send'));
}

async function verify(code: string) {
  fireEvent.changeText(screen.getByTestId('field-otp'), code);
  await waitFor(() => expect(isDisabled('contact-change-verify')).toBe(false));
  fireEvent.press(screen.getByTestId('contact-change-verify'));
}

describe('ChangeContactSheet', () => {
  it('shows nothing while no channel is being changed', () => {
    setup(null);
    expect(screen.queryByTestId('change-contact-sheet')).toBeNull();
  });

  it('proves a new email with a code: a second send, a wrong code, then the right one', async () => {
    const request = serve(MobileRequestEmailChangeOtpDocument, { requestEmailChangeOtp: SENT });
    const confirm = serve(MobileConfirmEmailChangeDocument, { confirmEmailChange: {} });
    const { onSaved, onClose } = setup('EMAIL');
    await send('field-email', NEW_EMAIL);
    expect(await screen.findByTestId('contact-change-test-code')).toHaveTextContent(/654321/);
    expect(request).toHaveBeenCalledWith({ email: NEW_EMAIL });

    request.mockResolvedValue({
      requestEmailChangeOtp: { ...SENT, dev_otp: null, resend_after_seconds: 60 },
    });
    fireEvent.press(screen.getByTestId('contact-change-resend'));
    await waitFor(() =>
      expect(screen.getByTestId('contact-change-resend')).toHaveTextContent(
        /^Resend in (1:00|0:5\d)$/,
      ),
    );
    expect(screen.queryByTestId('contact-change-test-code')).toBeNull();

    confirm.mockRejectedValueOnce(new Error('Incorrect code'));
    await verify('000000');
    expect(await screen.findByTestId('contact-change-error')).toHaveTextContent('Incorrect code');
    expect(onSaved).not.toHaveBeenCalled();
    await verify('654321');
    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(
        'EMAIL',
        expect.objectContaining({ email: NEW_EMAIL }),
        true,
      ),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sends a WhatsApp code to the new number and confirms it against that number', async () => {
    const request = serve(MobileRequestContactPhoneChangeOtpDocument, {
      requestContactPhoneChangeOtp: {
        challenge_id: 'c1',
        expires_at: null,
        resend_after_seconds: 30,
        test_code: null,
      },
    });
    const confirm = serve(MobileConfirmContactPhoneChangeDocument, {});
    const { onSaved } = setup('WHATSAPP');
    await send('field-number', '9000000009');
    await screen.findByTestId('field-otp');
    const number = { field: 'WHATSAPP', ext: '+91', num: '9000000009' };
    expect(request).toHaveBeenCalledWith(number);
    await verify('123456');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(confirm).toHaveBeenCalledWith({ ...number, otp: '123456' });
  });

  it('reopens the code box when the same address is asked for too soon, but not for another one', async () => {
    const request = serve(MobileRequestEmailChangeOtpDocument, { requestEmailChangeOtp: SENT });
    setup('EMAIL');
    await send('field-email', NEW_EMAIL);
    await screen.findByTestId('field-otp');
    request.mockRejectedValue(TOO_SOON);
    fireEvent.press(screen.getByTestId('contact-change-edit'));
    await send('field-email', 'typo@duncit.com');
    expect(await screen.findByTestId('contact-change-error')).toHaveTextContent('Please wait');
    expect(screen.queryByTestId('field-otp')).toBeNull();
    await send('field-email', NEW_EMAIL);
    expect(await screen.findByTestId('field-otp')).toBeOnTheScreen();
    expect(screen.getByTestId('contact-change-resend')).toHaveTextContent(/^Resend in 0:4\d$/);
  });

  it('stores the contact number without a code while its flag is off, and says why it could not', async () => {
    const save = serve(MobileSetContactPhoneNumberDocument, {});
    save.mockRejectedValueOnce(new Error('Number is in use'));
    const { onSaved, onClose } = setup('PHONE');
    await send('field-number', '9000000007');
    expect(await screen.findByTestId('contact-change-error')).toHaveTextContent('Number is in use');
    expect(onSaved).not.toHaveBeenCalled();
    await send('field-number', '9000000008');
    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(
        'PHONE',
        expect.objectContaining({ number: '9000000008' }),
        false,
      ),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('field-otp')).toBeNull();
  });
});
