import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { openRazorpayCheckout } from '@duncit/ui';
import { VenuePlans } from '../../src/plans';
import { m, q, sentAs, serverError, STAY_PENDING, VENUE } from '../common/floor';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { CHECKOUT, mountPlans, onSmart, payment, planReads, quote, status } from './planFixtures';

vi.mock('@duncit/ui', async (original) => ({ ...(await original<typeof import('@duncit/ui')>()), openRazorpayCheckout: vi.fn() }));

const sheet = vi.mocked(openRazorpayCheckout);
const SIGNED = { razorpay_payment_id: 'pay_9', razorpay_order_id: 'order_1', razorpay_signature: 'sig' };

const mount = (answers?: Record<string, ScriptedAnswer>) => mountPlans((logger) => <VenuePlans venueId={VENUE} posOrigin="https://m.duncit.com" logger={logger} />, answers);
const button = (plan: string) => screen.findByTestId(`plan-action-${plan}`);

/** Opens Smart's bill and presses Pay. */
const paySmart = async () => {
  fireEvent.click(await button('SMART'));
  await waitFor(() => expect(screen.getByTestId('plan-pay')).toBeEnabled());
  fireEvent.click(screen.getByTestId('plan-pay'));
};

beforeEach(() => {
  sheet.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('VenuePlans: what the owner sees', () => {
  it('shows the plan, the four prices and what each plan adds', async () => {
    mount();
    expect(await screen.findByTestId('plan-status')).toHaveTextContent('Free');
    expect(screen.getByTestId('plan-card-SMART')).toHaveTextContent('₹9,999');
    expect(screen.getByTestId('plan-card-SMART')).toHaveTextContent('per venue, per year, plus 18% GST');
    expect(screen.getByTestId('plan-card-SMART')).toHaveTextContent('Everything in Basic, and');
    expect(screen.getByTestId('plan-card-FREE')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('plan-card-FREE')).not.toHaveTextContent('GST');
    expect(await button('FREE')).toBeDisabled();
    expect(await button('BASIC')).toHaveTextContent('Get Basic');
  });

  it('marks what is not switched on yet, and does not sell a plan that adds nothing live', async () => {
    mount();
    const plus = await screen.findByTestId('plan-card-AI_SMART_PLUS');
    expect(within(plus).getAllByText('Coming soon').length).toBeGreaterThan(1);
    expect(await button('AI_SMART_PLUS')).toBeDisabled();
    const pos = within(screen.getByTestId('plan-card-SMART')).getByText('Counter billing (POS)');
    expect(pos).not.toHaveTextContent('Coming soon');
  });

  it('offers nothing below the plan held, and an upgrade above it', async () => {
    mount(planReads(onSmart(), [payment()]));
    expect(await button('SMART')).toHaveTextContent('Your plan');
    expect(screen.queryByTestId('plan-action-BASIC')).toBeNull();
    expect(screen.getByTestId('plan-status')).toHaveTextContent('Runs until 18 Dec 2027');
    expect(screen.getByTestId('plan-status')).toHaveTextContent('365 days left');
  });

  it('offers a renewal near the end, and tells what ended and what waits for money', async () => {
    mount(planReads(onSmart({ days_left: 20 })));
    expect(await button('SMART')).toHaveTextContent('Renew Smart');
  });

  it('says a plan ended, and that a chosen plan starts with its payment', async () => {
    mount(planReads(status({ status: 'EXPIRED', last_plan: 'SMART', ends_at: '2026-12-01T06:30:00.000Z', requested_plan: 'BASIC', payment_pending: true })));
    const card = await screen.findByTestId('plan-status');
    expect(card).toHaveTextContent('Smart ended on 01 Dec 2026. The venue is on Free now.');
    expect(card).toHaveTextContent('Basic is chosen. It starts when the payment is received.');
  });

  it('describes every feature in plain words with the plan it starts in', async () => {
    mount();
    const list = await screen.findByTestId('plan-features');
    expect(list).toHaveTextContent('Keep taking cash when the internet is down. Bills sync when it is back.');
    expect(list).toHaveTextContent('Visitor countAI Smart PlusComing soon');
  });

  it('lists each payment to the paisa with its reference, and says when there is none', async () => {
    const waiting = payment({ id: 'pay-2', status: 'PENDING', method: 'RAZORPAY', reference: null, note: null, paid_at: null, starts_at: null, ends_at: null });
    mount(planReads(onSmart(), [payment(), waiting]));
    const paid = await screen.findByTestId('plan-payment-pay-1');
    expect(paid).toHaveTextContent('Smart · ₹11,798.82');
    expect(paid).toHaveTextContent('Bank transfer · Reference: UTR-778');
    expect(paid).toHaveTextContent('Plan period: 18 Dec 2026 – 18 Dec 2027');
    expect(paid).toHaveTextContent('Paid by the owner');
    const other = screen.getByTestId('plan-payment-pay-2');
    expect(other).toHaveTextContent('Waiting for payment');
    expect(other).toHaveTextContent('17 Dec 2026 · Razorpay');
    expect(other).not.toHaveTextContent('Reference');
  });

  it('says there is no payment yet', async () => {
    mount();
    expect(await screen.findByTestId('plan-payments')).toHaveTextContent('No payment yet.');
  });
});

describe('VenuePlans: the POS link', () => {
  it('hands over the venue’s own link, open to use on a plan with the counter', async () => {
    mount(planReads(onSmart()));
    const card = await screen.findByTestId('pos-link');
    const link = `https://m.duncit.com/venues/smart/pos?venue=${VENUE}`;
    expect(within(card).getByRole('link', { name: link })).toHaveAttribute('href', link);
    expect(within(card).getByRole('link', { name: 'Open POS' })).toHaveAttribute('href', link);
    expect(within(card).getByRole('button', { name: 'Copy POS link' })).toBeInTheDocument();
  });

  it('tells a venue below Smart which plan the link needs', async () => {
    mount();
    const card = await screen.findByTestId('pos-link');
    expect(card).toHaveTextContent('The link works once the venue is on Smart.');
    expect(within(card).queryByRole('link', { name: 'Open POS' })).toBeNull();
  });
});

describe('VenuePlans: loading and failing', () => {
  it('waits on a spinner', () => {
    mount({ ...planReads(), VenuePlanStatus: STAY_PENDING });
    expect(screen.getByTestId('venue-plans-loading')).toBeInTheDocument();
  });

  it('says what went wrong, and reads everything again on Try again', async () => {
    let up = false;
    const { sent } = mount({ ...planReads(), VenuePlanStatus: () => (up ? q({ venuePlanStatus: status() }) : serverError('The venue was not found')) });
    expect(await screen.findByTestId('venue-plans-error')).toHaveTextContent('The venue was not found');
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('plan-status')).toBeInTheDocument();
    expect(sentAs(sent, 'VenuePlanList').length).toBeGreaterThan(1);
  });

  it.each(['VenuePlanList', 'VenuePlanPayments'])('fails as a whole when %s fails: money is never half shown', async (name) => {
    mount({ ...planReads(), [name]: serverError('Down') });
    expect(await screen.findByTestId('venue-plans-error')).toBeInTheDocument();
    expect(screen.queryByTestId('plan-status')).toBeNull();
  });
});

describe('VenuePlans: the bill', () => {
  it('shows the server’s bill with GST, and the year it buys', async () => {
    const { sent } = mount();
    fireEvent.click(await button('SMART'));
    const dialog = await screen.findByTestId('plan-checkout');
    expect(await within(dialog).findByTestId('plan-bill')).toHaveTextContent('Plan price₹9,999.00GST (18%)₹1,799.82To pay₹11,798.82');
    expect(dialog).toHaveTextContent('It starts as soon as your payment is confirmed.');
    expect(sentAs(sent, 'VenuePlanQuote')[0]).toEqual({ input: { venue_id: VENUE, plan: 'SMART' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('plan-checkout')).toBeNull());
    expect(sheet).not.toHaveBeenCalled();
  });

  it('shows the credit of an upgrade, and no GST line while Duncit charges none', async () => {
    const reads = planReads(onSmart({ plan: 'BASIC', days_left: 100 }));
    mount({ ...reads, VenuePlanQuote: q({ venuePlanQuote: quote({ move: 'UPGRADE', credit_paise: 137_000, gst_pct: 0, gst_paise: 0, total_paise: 862_900 }) }) });
    fireEvent.click(await button('SMART'));
    const bill = await screen.findByTestId('plan-bill');
    expect(bill).toHaveTextContent('Unused days of your current plan− ₹1,370.00');
    expect(bill).not.toHaveTextContent('GST');
  });

  it('says a renewal is added after the current year', async () => {
    mount({ ...planReads(onSmart({ days_left: 10 })), VenuePlanQuote: q({ venuePlanQuote: quote({ move: 'RENEW' }) }) });
    fireEvent.click(await button('SMART'));
    expect(await screen.findByText('One more year, added after your current plan ends.')).toBeInTheDocument();
  });

  it('cannot pay without a bill, and asks for it again', async () => {
    let up = false;
    mount({ ...planReads(), VenuePlanQuote: () => (up ? q({ venuePlanQuote: quote() }) : serverError('No quote')) });
    fireEvent.click(await button('SMART'));
    expect(await screen.findByTestId('plan-bill-error')).toHaveTextContent('No quote');
    expect(screen.getByTestId('plan-pay')).toBeDisabled();
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('plan-pay')).toHaveTextContent('Pay ₹11,798.82'));
  });
});

describe('VenuePlans: paying', () => {
  it('opens the sheet on the server’s order with our dialog gone, then starts the plan on the server’s word', async () => {
    let held = status();
    const { sent } = mount({
      ...planReads(),
      VenuePlanStatus: () => q({ venuePlanStatus: held }),
      StartVenuePlanPurchase: CHECKOUT,
      ConfirmVenuePlanPurchase: () => {
        held = onSmart();
        return m({ confirmVenuePlanPurchase: { id: 'buy-1', status: 'PAID' } });
      },
    });
    await paySmart();
    await waitFor(() => expect(sheet).toHaveBeenCalledTimes(1));
    const [order, handlers, color] = sheet.mock.calls[0];
    expect(order).toEqual({ key_id: 'rzp_test', order_id: 'order_1', amount: 1_179_882, currency: 'INR', name: 'Duncit', description: 'Smart plan, 1 year', prefill_contact: '' });
    expect(color).toMatch(/^#|rgb/);
    await waitFor(() => expect(screen.queryByTestId('plan-checkout')).toBeNull());
    expect(await button('BASIC')).toBeDisabled();

    handlers.onSuccess(SIGNED);
    expect(await screen.findByText('Payment received. Your Smart plan is on.')).toBeInTheDocument();
    expect(sentAs(sent, 'ConfirmVenuePlanPurchase')[0]).toEqual({ input: { purchase_id: 'buy-1', razorpay_payment_id: 'pay_9', razorpay_signature: 'sig' } });
    await waitFor(() => expect(screen.getByTestId('plan-status')).toHaveTextContent('Runs until'));
  });

  it.each([
    ['PENDING', 'We are confirming your payment.'],
    ['REVIEW', 'Payment received, but this venue already has a higher plan.'],
  ])('tells the owner not to worry when the payment is %s', async (state, words) => {
    mount({ ...planReads(), StartVenuePlanPurchase: CHECKOUT, ConfirmVenuePlanPurchase: m({ confirmVenuePlanPurchase: { id: 'buy-1', status: state } }) });
    await paySmart();
    await waitFor(() => expect(sheet).toHaveBeenCalled());
    sheet.mock.calls[0][1].onSuccess(SIGNED);
    expect(await screen.findByText(new RegExp(words))).toBeInTheDocument();
  });

  it('never says "pay again" when the confirmation is lost on the way', async () => {
    const { logger } = mount({ ...planReads(), StartVenuePlanPurchase: CHECKOUT, ConfirmVenuePlanPurchase: serverError('Network down') });
    await paySmart();
    await waitFor(() => expect(sheet).toHaveBeenCalled());
    sheet.mock.calls[0][1].onSuccess(SIGNED);
    expect(await screen.findByText(/do not pay again/)).toBeInTheDocument();
    expect(logger.error).toHaveBeenCalledWith('venue-plan', 'confirm', expect.anything());
  });

  it('treats an empty confirmation as still waiting', async () => {
    mount({ ...planReads(), StartVenuePlanPurchase: CHECKOUT, ConfirmVenuePlanPurchase: { confirmVenuePlanPurchase: null } });
    await paySmart();
    await waitFor(() => expect(sheet).toHaveBeenCalled());
    sheet.mock.calls[0][1].onSuccess(SIGNED);
    expect(await screen.findByText(/do not pay again/)).toBeInTheDocument();
  });

  it.each([
    [{ description: 'Your bank declined it' }, 'Your bank declined it'],
    [{ description: '' }, 'The payment did not go through. Nothing was changed.'],
    [null, 'You closed the payment. Nothing was charged.'],
  ])('explains a payment that did not happen (%o) and lets the owner try again', async (reason, words) => {
    mount({ ...planReads(), StartVenuePlanPurchase: CHECKOUT });
    await paySmart();
    await waitFor(() => expect(sheet).toHaveBeenCalled());
    sheet.mock.calls[0][1].onFailure(reason);
    expect(await screen.findByText(words)).toBeInTheDocument();
    await waitFor(async () => expect(await button('SMART')).toBeEnabled());
  });

  it('shows the server’s reason when no order could be opened, and keeps the bill on screen', async () => {
    const { logger } = mount({ ...planReads(), StartVenuePlanPurchase: serverError('This plan is coming soon') });
    await paySmart();
    expect(await screen.findByText('This plan is coming soon')).toBeInTheDocument();
    expect(sheet).not.toHaveBeenCalled();
    expect(screen.getByTestId('plan-checkout')).toBeInTheDocument();
    expect(logger.error).toHaveBeenCalledWith('venue-plan', 'start', expect.anything());
  });

  it('opens no sheet for an answer without an order', async () => {
    const { logger } = mount({ ...planReads(), StartVenuePlanPurchase: { startVenuePlanPurchase: null } });
    await paySmart();
    await waitFor(() => expect(logger.error).toHaveBeenCalledWith('venue-plan', 'start', expect.anything()));
    expect(sheet).not.toHaveBeenCalled();
  });

  it('locks the dialog while the order opens', async () => {
    mount({ ...planReads(), StartVenuePlanPurchase: STAY_PENDING });
    await paySmart();
    await waitFor(() => expect(screen.getByTestId('plan-pay')).toHaveTextContent('Opening payment…'));
    expect(screen.getByTestId('plan-pay')).toBeDisabled();
    expect(within(screen.getByTestId('plan-checkout')).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
