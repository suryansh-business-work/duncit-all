import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { ContactSnapshot } from '@duncit/utils';
import ContactSection from '../ContactSection';
import {
  CONFIRM_EMAIL_CHANGE,
  CONFIRM_PHONE_CHANGE,
  REQUEST_EMAIL_CHANGE_OTP,
  REQUEST_PHONE_CHANGE_OTP,
  SET_CONTACT_PHONE_NUMBER,
} from '../queries';
import { flagLink } from './kit';

// Availability is its own debounced hook; here the number is simply free.
vi.mock('../../../../forms/register/useSignupContactCheck', () => ({
  useSignupPhoneCheck: () => 'IDLE',
}));

/*
  An account may hold only one kind of contact: a number (signed up on
  WhatsApp) or an address (signed up with Google or Apple). Edit profile has to
  take the other one from nothing, all the way to stored.
*/
const EMAIL = 'first.address@example.test';
const NUMBER = '9000000007';

const addFirst = async (channel: 'EMAIL' | 'WHATSAPP' | 'PHONE', value: string) => {
  fireEvent.click(screen.getByTestId(`contact-change-${channel}`));
  const boxes = screen.getAllByRole('textbox');
  fireEvent.change(boxes[boxes.length - 1] as HTMLElement, { target: { value } });
  await waitFor(() => expect(screen.getByTestId('contact-change-send')).toBeEnabled());
  fireEvent.click(screen.getByTestId('contact-change-send'));
};

const typeCode = async (code: string) => {
  await screen.findByTestId('contact-otp-step');
  const boxes = screen.getAllByRole('textbox');
  fireEvent.change(boxes[boxes.length - 1] as HTMLElement, { target: { value: code } });
  await waitFor(() => expect(screen.getByTestId('contact-change-verify')).toBeEnabled());
  fireEvent.click(screen.getByTestId('contact-change-verify'));
};

const mount = (snapshot: ContactSnapshot, mocks: MockedResponse[]) => {
  const onChanged = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={flagLink(false, mocks)}>
      <ContactSection snapshot={snapshot} onChanged={onChanged} />
    </MockedProvider>,
  );
  return onChanged;
};

describe('adding a first contact from Edit profile', () => {
  it('gives a number-only account an address, proved by a code', async () => {
    const onChanged = mount({ email: null, whatsapp_extension: '+91', whatsapp_number: '9000000003' }, [
      {
        request: { query: REQUEST_EMAIL_CHANGE_OTP, variables: { email: EMAIL } },
        result: { data: { requestEmailChangeOtp: { ok: true, dev_otp: '654321' } } },
      },
      {
        request: { query: CONFIRM_EMAIL_CHANGE, variables: { email: EMAIL, otp: '654321' } },
        result: { data: { confirmEmailChange: { user_id: 'u1', email: EMAIL, is_email_verified: true } } },
      },
    ]);

    await addFirst('EMAIL', EMAIL);
    await typeCode('654321');

    await waitFor(() =>
      expect(onChanged).toHaveBeenCalledWith('EMAIL', expect.objectContaining({ email: EMAIL })),
    );
  });

  it('gives an address-only account a WhatsApp number, proved by a code', async () => {
    const onChanged = mount({ email: EMAIL, whatsapp_number: '' }, [
      {
        request: { query: REQUEST_PHONE_CHANGE_OTP, variables: { field: 'WHATSAPP', ext: '+91', num: NUMBER } },
        result: {
          data: { requestContactPhoneChangeOtp: { challenge_id: 'c', resend_after_seconds: 0, test_code: '111222' } },
        },
      },
      {
        request: {
          query: CONFIRM_PHONE_CHANGE,
          variables: { field: 'WHATSAPP', ext: '+91', num: NUMBER, otp: '111222' },
        },
        result: {
          data: {
            confirmContactPhoneChange: {
              user_id: 'u1',
              phone_number: null,
              phone_extension: null,
              is_phone_verified: false,
              whatsapp_number: NUMBER,
              whatsapp_extension: '+91',
            },
          },
        },
      },
    ]);

    await addFirst('WHATSAPP', NUMBER);
    await typeCode('111222');

    await waitFor(() =>
      expect(onChanged).toHaveBeenCalledWith('WHATSAPP', expect.objectContaining({ whatsapp_number: NUMBER })),
    );
  });

  it('gives an address-only account a contact number, saved straight while phone OTP is off', async () => {
    const onChanged = mount({ email: EMAIL, phone_number: '' }, [
      {
        request: { query: SET_CONTACT_PHONE_NUMBER, variables: { ext: '+91', num: NUMBER } },
        result: {
          data: {
            setContactPhoneNumber: {
              user_id: 'u1',
              phone_number: NUMBER,
              phone_extension: '+91',
              is_phone_verified: false,
            },
          },
        },
      },
    ]);

    await addFirst('PHONE', NUMBER);

    await waitFor(() =>
      expect(onChanged).toHaveBeenCalledWith('PHONE', expect.objectContaining({ phone_number: NUMBER })),
    );
  });
});
