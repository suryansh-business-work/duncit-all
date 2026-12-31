import '@testing-library/jest-dom/vitest';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';

import { CheckoutContactGate, useContactGate } from '..';
import { opLink, type OpHandler } from '../../../__tests__/op-link';

// The two profile flows have their own tests; here only the wiring into them matters.
vi.mock('../../../pages/profile-page/email-verification-form', () => ({
  default: ({ email, autoSend, onVerified }: { email: string; autoSend: boolean; onVerified: () => void }) => (
    <button type="button" data-testid="email-step" data-auto={String(autoSend)} onClick={onVerified}>
      {email}
    </button>
  ),
}));
vi.mock('../../../pages/account-page/contact-change/ChangeContactDialog', () => ({
  default: ({ channel, onSaved, onClose }: { channel: string; onSaved: () => void; onClose: () => void }) => (
    <div data-testid="change-contact" data-channel={channel}>
      <button type="button" data-testid="change-saved" onClick={onSaved}>
        saved
      </button>
      <button type="button" data-testid="change-closed" onClick={onClose}>
        closed
      </button>
    </div>
  ),
}));

const warn = vi.hoisted(() => vi.fn());
vi.mock('@duncit/logs', async (actual) => {
  const real = await actual<typeof import('@duncit/logs')>();
  return { ...real, logs: { ...real.logs, mWeb: { ...real.logs.mWeb, warn } } };
});

const pay = vi.fn();
afterEach(() => {
  pay.mockReset();
  warn.mockReset();
});

const account = (over: Record<string, unknown> = {}) => ({
  __typename: 'User',
  user_id: 'u1',
  email: 'asha@example.test',
  is_email_verified: true,
  phone_extension: '+91',
  phone_number: '',
  whatsapp_extension: '+91',
  whatsapp_number: '9876543210',
  whatsapp_verified_at: null,
  ...over,
});

function Surface({ pod, paying = false }: Readonly<{ pod: boolean; paying?: boolean }>) {
  const gate = useContactGate(pod);
  return (
    <>
      <CheckoutContactGate gate={gate} paying={paying} />
      <button type="button" disabled={gate.blocked} onClick={() => gate.beforePay(pay)}>
        Pay
      </button>
    </>
  );
}

const sent = (test_code: string | null = '123456') => () => ({
  requestMyNumberVerificationOtp: {
    __typename: 'NumberVerificationOtp',
    expires_at: new Date(Date.now() + 300_000).toISOString(),
    resend_after_seconds: 0,
    test_code,
  },
});
const confirmed = () => ({
  confirmMyNumberVerificationOtp: { __typename: 'Verification', type: 'WHATSAPP', status: 'APPROVED' },
});

function mount(
  me: Record<string, unknown> | null,
  { pod = true, paying = false, handlers = {} as Record<string, OpHandler>, strict = false } = {},
) {
  const ops = opLink({
    CheckoutEligibility: () => ({ me }),
    RequestMyNumberVerificationOtp: sent(),
    ConfirmMyNumberVerificationOtp: confirmed,
    ...handlers,
  });
  const tree = (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <Surface pod={pod} paying={paying} />
    </MockedProvider>
  );
  render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return ops;
}

const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const payButton = () => screen.getByRole('button', { name: 'Pay' });
const typeCode = () => fireEvent.change(screen.getByTestId('field-otp'), { target: { value: '123456' } });
const unproved = { is_email_verified: false };

describe('a checkout with no proved contact', () => {
  it('offers both ways to prove one and keeps Pay shut, wording each surface', async () => {
    mount(account(unproved));
    expect(await screen.findByTestId('checkout-requirements')).toHaveTextContent('Where should your ticket go?');
    expect(payButton()).toBeDisabled();
    expect(screen.queryByTestId('pod-ticket-card')).not.toBeInTheDocument();
  });

  it('words the shop gate about the order', async () => {
    mount(account(unproved), { pod: false });
    expect(await screen.findByTestId('checkout-requirements')).toHaveTextContent('about your order');
  });

  it('proves an address already on the account with the profile’s email step', async () => {
    const ops = mount(account(unproved));
    fireEvent.click(await screen.findByTestId('checkout-verify-email'));
    const step = screen.getByTestId('email-step');
    expect(step).toHaveTextContent('asha@example.test');
    expect(step).toHaveAttribute('data-auto', 'true');
    fireEvent.click(step);
    await waitFor(() => expect(ops.callsTo('CheckoutEligibility')).toHaveLength(2));
    expect(screen.queryByTestId('email-step')).not.toBeInTheDocument();
    expect(pay).not.toHaveBeenCalled();
  });

  it('adds an address first when the account has none', async () => {
    mount(account({ ...unproved, email: null }));
    fireEvent.click(await screen.findByTestId('checkout-verify-email'));
    expect(screen.getByTestId('change-contact')).toHaveAttribute('data-channel', 'EMAIL');
    click('change-closed');
    expect(screen.queryByTestId('change-contact')).not.toBeInTheDocument();
  });

  it('takes a number first when the account has no WhatsApp number', async () => {
    const ops = mount(account({ ...unproved, whatsapp_number: null }));
    fireEvent.click(await screen.findByTestId('checkout-verify-whatsapp'));
    expect(screen.getByTestId('change-contact')).toHaveAttribute('data-channel', 'WHATSAPP');
    click('change-saved');
    await waitFor(() => expect(ops.callsTo('CheckoutEligibility')).toHaveLength(2));
  });

  it('sends a WhatsApp code to the number on the account and proves it', async () => {
    const ops = mount(account(unproved), { strict: true });
    fireEvent.click(await screen.findByTestId('checkout-verify-whatsapp'));
    expect(screen.getByTestId('sending-code')).toHaveTextContent('+91 9876543210');
    expect(await screen.findByTestId('otp-test-code')).toHaveTextContent('123456');
    expect(ops.callsTo('RequestMyNumberVerificationOtp')).toHaveLength(1);
    expect(ops.callsTo('RequestMyNumberVerificationOtp')[0]?.variables).toEqual({ field: 'WHATSAPP' });
    typeCode();
    await waitFor(() =>
      expect(ops.callsTo('ConfirmMyNumberVerificationOtp')[0]?.variables).toEqual({
        field: 'WHATSAPP',
        otp: '123456',
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('contact-verify-dialog')).not.toBeInTheDocument());
  });

  it('says why a code was refused, and can send another or change the number', async () => {
    const ops = mount(account(unproved), {
      handlers: {
        ConfirmMyNumberVerificationOtp: () => {
          throw new GraphQLError('That code is not right');
        },
        RequestMyNumberVerificationOtp: sent(null),
      },
    });
    fireEvent.click(await screen.findByTestId('checkout-verify-whatsapp'));
    await screen.findByTestId('otp-step');
    typeCode();
    expect(await screen.findByTestId('otp-error')).toHaveTextContent('That code is not right');
    click('otp-resend');
    await waitFor(() => expect(ops.callsTo('RequestMyNumberVerificationOtp')).toHaveLength(2));
    click('pod-change-whatsapp');
    expect(screen.getByTestId('change-contact')).toHaveAttribute('data-channel', 'WHATSAPP');
  });

  it('opens the boxes anyway when a code already went out, and shows a failed send', async () => {
    mount(account(unproved), {
      handlers: {
        RequestMyNumberVerificationOtp: () => {
          throw new GraphQLError('Please wait', { extensions: { code: 'OTP_TOO_SOON', retry_after_seconds: 30 } });
        },
      },
    });
    fireEvent.click(await screen.findByTestId('checkout-verify-whatsapp'));
    expect(await screen.findByTestId('otp-error')).toHaveTextContent('Please wait');
  });
});

describe('a pod booking with a proved email', () => {
  it('says where the ticket goes, and offers WhatsApp too', async () => {
    mount(account(), { paying: true });
    const card = await screen.findByTestId('pod-ticket-card');
    expect(card).toHaveTextContent('Your ticket will come on email');
    expect(screen.getByTestId('pod-ticket-email')).toHaveTextContent('asha@example.test');
    expect(screen.queryByTestId('pod-ticket-whatsapp')).not.toBeInTheDocument();
    expect(screen.getByTestId('pod-opening-payment')).toHaveTextContent('Opening secure payment');
    click('pod-want-whatsapp');
    expect(await screen.findByTestId('otp-step')).toBeInTheDocument();
  });

  it('lists email and WhatsApp when both are verified, and offers nothing more', async () => {
    mount(account({ whatsapp_verified_at: '2026-01-01' }));
    expect(await screen.findByText('Your ticket will come on email and WhatsApp')).toBeInTheDocument();
    expect(screen.getByTestId('pod-ticket-email')).toHaveTextContent('asha@example.test');
    expect(screen.getByTestId('pod-ticket-whatsapp')).toHaveTextContent('+91 9876543210');
    expect(screen.queryByTestId('pod-want-whatsapp')).not.toBeInTheDocument();
  });

  it('blanks a missing address rather than printing it', async () => {
    mount(account({ email: null }));
    expect(await screen.findByTestId('pod-ticket-email')).not.toHaveTextContent(/null|undefined/);
  });

  it('asks once at Pay, and pays on "email only"', async () => {
    mount(account({ whatsapp_number: '' }));
    await screen.findByTestId('pod-ticket-card');
    fireEvent.click(payButton());
    expect(pay).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pod-whatsapp-number')).not.toBeInTheDocument();
    click('pod-whatsapp-no');
    expect(pay).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('pod-ticket-card')).toHaveTextContent('by email only');
    expect(screen.queryByTestId('pod-want-whatsapp')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pay', hidden: true }));
    expect(pay).toHaveBeenCalledTimes(2);
  });

  it('holds the payment while WhatsApp is verified, then runs it', async () => {
    mount(account());
    await screen.findByTestId('pod-ticket-card');
    fireEvent.click(payButton());
    expect(screen.getByTestId('pod-whatsapp-number')).toHaveTextContent('+91 9876543210');
    click('pod-whatsapp-yes');
    await screen.findByTestId('otp-step');
    typeCode();
    await waitFor(() => expect(pay).toHaveBeenCalledTimes(1));
  });

  it('drops the waiting payment when the question is closed', async () => {
    mount(account());
    await screen.findByTestId('pod-ticket-card');
    fireEvent.click(payButton());
    click('contact-verify-dialog-close');
    await waitFor(() => expect(screen.queryByTestId('pod-whatsapp-yes')).not.toBeInTheDocument());
    expect(pay).not.toHaveBeenCalled();
  });

  it('logs a failed re-read and still carries on', async () => {
    let reads = 0;
    mount(account(), {
      handlers: {
        CheckoutEligibility: () => {
          reads += 1;
          if (reads > 1) throw new Error('offline');
          return { me: account() };
        },
      },
    });
    fireEvent.click(await screen.findByTestId('pod-want-whatsapp'));
    await screen.findByTestId('otp-step');
    typeCode();
    await waitFor(() => expect(warn).toHaveBeenCalledWith('useContactGate', 'refetch', expect.anything()));
  });
});

describe('other accounts', () => {
  it('shows a number-only account its WhatsApp number, with nothing to add', async () => {
    mount(account({ email: null, is_email_verified: false, whatsapp_verified_at: '2026-01-01T00:00:00.000Z' }));
    const card = await screen.findByTestId('pod-ticket-card');
    expect(card).toHaveTextContent('Your ticket will come on WhatsApp');
    expect(screen.getByTestId('pod-ticket-whatsapp')).toHaveTextContent('+91 9876543210');
    expect(screen.queryByTestId('pod-ticket-email')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pod-want-whatsapp')).not.toBeInTheDocument();
    fireEvent.click(payButton());
    expect(pay).toHaveBeenCalledTimes(1);
  });

  it('pays a shop order straight away, with no ticket card', async () => {
    const ops = mount(account(), { pod: false });
    await waitFor(() => expect(ops.callsTo('CheckoutEligibility')).toHaveLength(1));
    await waitFor(() => expect(payButton()).toBeEnabled());
    fireEvent.click(payButton());
    expect(pay).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pod-ticket-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-requirements')).not.toBeInTheDocument();
  });

  it('claims nothing while nobody is known to be signed in', async () => {
    const ops = mount(null);
    await waitFor(() => expect(ops.callsTo('CheckoutEligibility')).toHaveLength(1));
    expect(screen.queryByTestId('checkout-requirements')).not.toBeInTheDocument();
    expect(payButton()).toBeEnabled();
  });
});
