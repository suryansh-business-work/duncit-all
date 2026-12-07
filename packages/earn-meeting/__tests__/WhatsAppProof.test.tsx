// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WhatsAppProof, type WhatsAppProofViews } from '../src/react/WhatsAppProof';
import { copy, mockApi, ok, refused, URL } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

/** Views that show what they were handed, so a test reads what the step passed on. */
const VIEWS: WhatsAppProofViews = {
  Loading: ({ loading, error, onRetry, loadingLabel, retryLabel }) => (loading ? <p>{loadingLabel}</p> : <button onClick={onRetry}>{`${error ?? ''} ${retryLabel}`}</button>),
  Code: ({ destination, testCode, onVerify, onResend }) => (
    <div>
      <p>{`sent to ${destination} ${testCode ?? 'no test code'}`}</p>
      <button onClick={() => onVerify('4321').catch(() => undefined)}>verify</button>
      <button onClick={onResend}>resend</button>
    </div>
  ),
};

const draw = (onVerified = vi.fn()) => {
  render(<WhatsAppProof views={VIEWS} graphqlUrl={URL} phoneExtension="+91" phoneNumber="9876543210" email="asha@example.com" copy={copy} onVerified={onVerified} />);
  return onVerified;
};

describe('WhatsAppProof', () => {
  it('says the code is on its way, then shows the code boxes for the number', async () => {
    mockApi({ EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { dev_otp: '4321' } }) });
    draw();
    expect(screen.getByText(copy.sending)).toBeInTheDocument();
    expect(await screen.findByText('sent to +91 9876543210 4321')).toBeInTheDocument();
  });

  it('hands on the token once the code is right, and sends again on resend', async () => {
    const api = mockApi({
      EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { dev_otp: null } }),
      EarnRoleWhatsAppVerify: () => ok({ verifySignupWhatsAppOtp: { whatsapp_token: 'wa-proof' } }),
    });
    const onVerified = draw();
    fireEvent.click(await screen.findByRole('button', { name: 'verify' }));
    await waitFor(() => expect(onVerified).toHaveBeenCalledWith('wa-proof'));
    fireEvent.click(screen.getByRole('button', { name: 'resend' }));
    await screen.findByText('sent to +91 9876543210 no test code');
    expect(api.ops()).toEqual(['EarnRoleWhatsAppOtp', 'EarnRoleWhatsAppVerify', 'EarnRoleWhatsAppOtp']);
  });

  it("shows the server's refusal with a retry that sends again", async () => {
    let taken = true;
    mockApi({ EarnRoleWhatsAppOtp: () => (taken ? refused('This number is already registered') : ok({ requestSignupWhatsAppOtp: { dev_otp: null } })) });
    draw();
    const retry = await screen.findByRole('button', { name: `This number is already registered ${copy.retry}` });
    taken = false;
    fireEvent.click(retry);
    expect(await screen.findByText('sent to +91 9876543210 no test code')).toBeInTheDocument();
  });
});
