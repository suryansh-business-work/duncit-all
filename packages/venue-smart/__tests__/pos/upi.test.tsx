import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ScriptedAnswer } from './scriptedLink';
import { UPI_POLL_MS } from '../../src/pos/pay/UpiQr';
import { m, order, payment, serverError } from './posFixtures';
import { deskServer, inputsOf, mountDesk, openPay, paidBill, paymentAnswer, type DeskServer } from './deskServer';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
});

describe('UPI on the venue Razorpay', () => {
  const qrFor = (closeBy: string | null) => payment({ id: 'p-upi', method: 'UPI', status: 'PENDING', qr_image_url: 'https://pay.example/qr.png', qr_close_by: closeBy });
  const waiting = order({ pending_paise: 4000, due_paise: 0, version: 2 });
  const future = () => new Date(Date.now() + 10 * 60_000).toISOString();

  /** Advance past one poll and let the check's answer land. */
  const poll = async () => {
    await act(async () => {
      vi.advanceTimersByTime(UPI_POLL_MS);
    });
  };

  function upiServer(close: string | null, checks: ScriptedAnswer[]) {
    const server = deskServer();
    const extra: Record<string, ScriptedAnswer> = {
      WebPosStartUpi: paymentAnswer(server, 'startVenuePosUpiPayment', waiting, qrFor(close)),
      WebPosCheckUpi: (variables) => {
        const next = checks.shift() ?? checks.at(-1);
        return typeof next === 'function' ? next(variables) : (next as never);
      },
    };
    return { server, extra };
  }

  const pendingCheck = (server: DeskServer, close: string | null): ScriptedAnswer => () => m({ checkVenuePosUpiPayment: { order: server.bill, payment: qrFor(close) } });

  it('shows the QR, keeps asking the server, and is paid only when the server says so', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const close = future();
    const checks: ScriptedAnswer[] = [];
    const { server, extra } = upiServer(close, checks);
    checks.push(pendingCheck(server, close), serverError('INTERNAL', 'Razorpay slow'), paymentAnswer(server, 'checkVenuePosUpiPayment', paidBill, payment({ id: 'p-upi', method: 'UPI' })));
    mountDesk(server, { extra });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-UPI'));
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    const qr = await within(dialog).findByTestId('upi-qr');
    expect(within(qr).getByRole('img', { name: 'UPI QR code for ₹40' }).getAttribute('src')).toBe('https://pay.example/qr.png');
    expect(within(qr).getByText('Waiting for the payment…')).toBeTruthy();
    expect(inputsOf(server, 'WebPosStartUpi')[0]).toMatchObject({ order_id: 'o-1', amount_paise: 4000 });

    await poll();
    await waitFor(() => expect(inputsOf(server, 'WebPosCheckUpi')).toHaveLength(1));
    expect(inputsOf(server, 'WebPosCheckUpi')[0]).toEqual({ order_id: 'o-1', payment_id: 'p-upi' });
    expect(within(qr).getByText('Waiting for the payment…')).toBeTruthy();

    await poll();
    expect(await within(qr).findByText('Could not check the payment just now.')).toBeTruthy();

    await poll();
    expect(await screen.findByText('UPI payment received')).toBeTruthy();
    expect(await within(dialog).findByText('Paid in full')).toBeTruthy();
  });

  it('says the QR closed without a payment and offers a new one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { server, extra } = upiServer(future(), []);
    extra.WebPosCheckUpi = () => m({ checkVenuePosUpiPayment: { order: server.bill, payment: payment({ id: 'p-upi', method: 'UPI', status: 'FAILED' }) } });
    mountDesk(server, { extra });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-UPI'));
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    await within(dialog).findByTestId('upi-qr');
    await poll();
    expect(await within(dialog).findByText('The QR closed without a payment.')).toBeTruthy();
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(within(dialog).queryByTestId('upi-check-again')).toBeNull();
    fireEvent.click(within(dialog).getByTestId('upi-new-qr'));
    expect(await within(dialog).findByTestId('pay-upi-form')).toBeTruthy();
  });

  it('stops asking once the QR has closed, then checks again on request', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const past = new Date(Date.now() - 1000).toISOString();
    const checks: ScriptedAnswer[] = [];
    const { server, extra } = upiServer(past, checks);
    checks.push(pendingCheck(server, past), serverError('INTERNAL'), paymentAnswer(server, 'checkVenuePosUpiPayment', paidBill, payment({ id: 'p-upi', method: 'UPI' })));
    mountDesk(server, { extra });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-UPI'));
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    await within(dialog).findByTestId('upi-qr');
    await poll();
    expect(await within(dialog).findByText('No payment yet. Check again, or try another method.')).toBeTruthy();
    await poll();
    await poll();
    expect(inputsOf(server, 'WebPosCheckUpi')).toHaveLength(1);
    fireEvent.click(within(dialog).getByTestId('upi-check-again'));
    await waitFor(() => expect(inputsOf(server, 'WebPosCheckUpi')).toHaveLength(2));
    expect(within(dialog).getByText('No payment yet. Check again, or try another method.')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('upi-check-again'));
    expect(await within(dialog).findByText('Paid in full')).toBeTruthy();
  });

  it('never asks over a check still on its way, and keeps waiting when the server names no payment', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const close = future();
    const checks: ScriptedAnswer[] = [];
    const { server, extra } = upiServer(close, checks);
    let release: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => (release = resolve));
    const link = () => m({ checkVenuePosUpiPayment: { order: server.bill, payment: null } });
    let first = true;
    extra.WebPosCheckUpi = () => {
      if (!first) return link();
      first = false;
      return slow.then(link);
    };
    mountDesk(server, { extra });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-UPI'));
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    const qr = await within(dialog).findByTestId('upi-qr');
    await poll();
    await poll();
    expect(inputsOf(server, 'WebPosCheckUpi')).toHaveLength(1);
    await act(async () => {
      release();
      await slow;
    });
    await poll();
    await waitFor(() => expect(inputsOf(server, 'WebPosCheckUpi')).toHaveLength(2));
    expect(within(qr).getByText('Waiting for the payment…')).toBeTruthy();
  });

  it('asks nothing more once the dialog is closed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const close = future();
    const checks: ScriptedAnswer[] = [];
    const { server, extra } = upiServer(close, checks);
    checks.push(pendingCheck(server, close));
    mountDesk(server, { extra });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-UPI'));
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    await within(dialog).findByTestId('upi-qr');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('pay-dialog')).toBeNull());
    await poll();
    await poll();
    expect(inputsOf(server, 'WebPosCheckUpi')).toHaveLength(0);
  });

  it('stays on the form when the server started no QR, or refused one', async () => {
    const server = deskServer();
    let started = 0;
    mountDesk(server, {
      extra: {
        WebPosStartUpi: () => {
          started += 1;
          return started === 1 ? m({ startVenuePosUpiPayment: { order: server.bill, payment: null } }) : serverError('POS_PAYMENT_ACCOUNT_MISSING');
        },
      },
    });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-UPI'));
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    await waitFor(() => expect(inputsOf(server, 'WebPosStartUpi')).toHaveLength(1));
    expect(within(dialog).getByTestId('pay-upi-form')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await screen.findByText(/needs your venue’s Razorpay account/)).toBeTruthy();
    expect(within(dialog).queryByTestId('upi-qr')).toBeNull();
  });

  it('shows no QR picture when the server sent none', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const server = deskServer();
    mountDesk(server, {
      extra: { WebPosStartUpi: paymentAnswer(server, 'startVenuePosUpiPayment', waiting, payment({ id: 'p-upi', method: 'UPI', status: 'PENDING', qr_close_by: null })) },
    });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-UPI'));
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    const qr = await within(dialog).findByTestId('upi-qr');
    expect(within(qr).queryByRole('img')).toBeNull();
    expect(within(qr).getByText('Ask the guest to scan and pay ₹40.')).toBeTruthy();
  });
});
