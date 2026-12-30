import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';

import VerifyWhatsappStep from '../VerifyWhatsappStep';
import { REQUEST_SIGNUP_OTP } from '../queries';
import { opLink, type OpHandler } from '../../../__tests__/op-link';

function mount(handlers: Record<string, OpHandler>, over: Partial<Parameters<typeof VerifyWhatsappStep>[0]> = {}) {
  const ops = opLink(handlers);
  const onVerified = vi.fn();
  const onEdit = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <VerifyWhatsappStep
        extension="+91"
        number="9000000001"
        creating={false}
        onVerified={onVerified}
        onEdit={onEdit}
        {...over}
      />
    </MockedProvider>,
  );
  return { ops, onVerified, onEdit };
}

const sent =
  (dev_otp: string | null = null) =>
  () => ({
    requestSignupWhatsAppOtp: {
      __typename: 'OtpResult',
      ok: true,
      dev_otp,
      expires_at: new Date(Date.now() + 300_000).toISOString(),
      resend_after_seconds: 0,
    },
  });
const proof = () => ({
  verifySignupWhatsAppOtp: { __typename: 'OtpProof', ok: true, whatsapp_token: 'proof-token' },
});
const typeCode = (value: string) => fireEvent.change(screen.getByTestId('field-otp'), { target: { value } });

describe('VerifyWhatsappStep', () => {
  it('shows the sending state, then the boxes, for a code sent as the step opens', async () => {
    const { ops } = mount({ RequestSignupWhatsAppOtp: sent('123456') });
    expect(screen.getByTestId('sending-code')).toHaveTextContent('To +91 9000000001 on WhatsApp');
    expect(await screen.findByTestId('otp-test-code')).toHaveTextContent('123456');
    expect(screen.queryByTestId('sending-code')).not.toBeInTheDocument();
    expect(screen.getByText('Enter the code we sent to +91 9000000001 on WhatsApp.')).toBeInTheDocument();
    expect(ops.callsTo('RequestSignupWhatsAppOtp')).toHaveLength(1);
    expect(ops.callsTo('RequestSignupWhatsAppOtp')[0]?.variables).toEqual({
      ext: '+91',
      num: '9000000001',
      email: null,
    });
  });

  it('sends one code even when React runs the effect twice', async () => {
    const ops = opLink({ RequestSignupWhatsAppOtp: sent() });
    render(
      <StrictMode>
        <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
          <VerifyWhatsappStep
            extension="+91"
            number="9000000001"
            creating={false}
            onVerified={vi.fn()}
            onEdit={vi.fn()}
          />
        </MockedProvider>
      </StrictMode>,
    );
    await screen.findByTestId('otp-step');
    expect(ops.callsTo('RequestSignupWhatsAppOtp')).toHaveLength(1);
  });

  it('proves the number as soon as the sixth digit is typed, and not before', async () => {
    const { ops, onVerified } = mount({ RequestSignupWhatsAppOtp: sent(), VerifySignupWhatsAppOtp: proof });
    await screen.findByTestId('otp-step');
    expect(screen.queryByTestId('otp-test-code')).not.toBeInTheDocument();
    typeCode('65432');
    expect(ops.callsTo('VerifySignupWhatsAppOtp')).toHaveLength(0);
    // Letters and spaces a paste brings along are dropped.
    typeCode('65 43 21');
    await waitFor(() => expect(onVerified).toHaveBeenCalledWith('proof-token'));
    expect(ops.callsTo('VerifySignupWhatsAppOtp')[0]?.variables).toEqual({
      ext: '+91',
      num: '9000000001',
      otp: '654321',
    });
  });

  it('shows a wrong code and does not move on', async () => {
    const { onVerified } = mount({
      RequestSignupWhatsAppOtp: sent(),
      VerifySignupWhatsAppOtp: () => {
        throw new Error('That code is not right');
      },
    });
    await screen.findByTestId('otp-step');
    typeCode('000000');
    expect(await screen.findByTestId('otp-error')).toHaveTextContent('not right');
    expect(onVerified).not.toHaveBeenCalled();
  });

  it('says why the code could not be sent, and sends again on request', async () => {
    let calls = 0;
    const { ops, onEdit } = mount({
      RequestSignupWhatsAppOtp: () => {
        calls += 1;
        if (calls === 1) throw new Error('This number already has an account');
        return sent('777777')();
      },
    });
    expect(await screen.findByTestId('signup-verify-error')).toHaveTextContent('already has an account');
    fireEvent.click(screen.getByTestId('signup-edit-number'));
    expect(onEdit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('signup-resend'));
    expect(await screen.findByTestId('otp-test-code')).toHaveTextContent('777777');
    expect(ops.callsTo('RequestSignupWhatsAppOtp')).toHaveLength(2);
  });

  it('opens the boxes when a code is already out, with the wait and the reason', async () => {
    render(
      <MockedProvider
        mockLinkDefaultOptions={{ delay: 0 }}
        mocks={[
          {
            request: {
              query: REQUEST_SIGNUP_OTP,
              variables: { ext: '+91', num: '9000000001', email: null },
            },
            result: {
              errors: [
                new GraphQLError('Wait 45s before asking again', {
                  extensions: { retry_after_seconds: 45 },
                }),
              ],
            },
          },
        ]}
      >
        <VerifyWhatsappStep
          extension="+91"
          number="9000000001"
          creating={false}
          onVerified={vi.fn()}
          onEdit={vi.fn()}
        />
      </MockedProvider>,
    );
    expect(await screen.findByTestId('otp-step')).toBeInTheDocument();
    expect(screen.getByTestId('otp-error')).toHaveTextContent('Wait 45s');
    expect(screen.getByTestId('otp-resend')).toHaveTextContent(/^Resend in 0:4\d$/);
    expect(screen.getByTestId('otp-resend')).toBeDisabled();
  });

  it('sends another code from the boxes', async () => {
    const { ops } = mount({ RequestSignupWhatsAppOtp: sent() });
    await screen.findByTestId('otp-step');
    fireEvent.click(screen.getByTestId('otp-resend'));
    await waitFor(() => expect(ops.callsTo('RequestSignupWhatsAppOtp')).toHaveLength(2));
  });

  it('shows why the account was refused while the proof is being spent', async () => {
    mount(
      { RequestSignupWhatsAppOtp: sent() },
      { creating: true, refusal: 'This number already has an account' },
    );
    await screen.findByTestId('otp-step');
    expect(screen.getByTestId('otp-error')).toHaveTextContent('already has an account');
    expect(screen.getByTestId('field-otp')).toBeDisabled();
  });
});
