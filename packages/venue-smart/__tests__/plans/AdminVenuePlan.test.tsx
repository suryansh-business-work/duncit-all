import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AdminVenuePlan, PlanPrices, VenuePlanChooser } from '../../src/plans';
import { m, q, sentAs, serverError, STAY_PENDING, VENUE } from '../common/floor';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { mountPlans, OFFERS, onSmart, payment, planReads, quote, status, usage } from './planFixtures';

const mount = (answers?: Record<string, ScriptedAnswer>, canRecord = true) =>
  mountPlans((logger) => <AdminVenuePlan venueId={VENUE} posOrigin="https://partners-app.duncit.com" canRecord={canRecord} logger={logger} />, answers);

/** Opens a select inside `scope` and picks an option. */
const pick = async (scope: HTMLElement, label: string, option: string) => {
  fireEvent.mouseDown(within(scope).getByRole('combobox', { name: label }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

const openRecord = async () => {
  fireEvent.click(await screen.findByTestId('plan-record-open'));
  const dialog = await screen.findByTestId('plan-record');
  await within(dialog).findByTestId('plan-payment-form');
  return dialog;
};

const fillPayment = (dialog: HTMLElement, amount: string) => {
  fireEvent.change(within(dialog).getByLabelText(/Amount received/), { target: { value: amount } });
  fireEvent.change(within(dialog).getByLabelText(/Reference number/), { target: { value: 'UTR-900' } });
  fireEvent.click(within(dialog).getByTestId('plan-payment-submit'));
};

describe('AdminVenuePlan: the plan and its payment', () => {
  it('shows the plan that is on, the money received, the link and the payments', async () => {
    mount(planReads(onSmart(), [payment()]));
    expect(await screen.findByTestId('plan-status')).toHaveTextContent('Smart');
    expect(screen.getByTestId('plan-payment-state')).toHaveTextContent('Payment received');
    expect(screen.getByTestId('pos-link')).toHaveTextContent(`https://partners-app.duncit.com/venues/smart/pos?venue=${VENUE}`);
    expect(screen.getByTestId('plan-payment-pay-1')).toHaveTextContent('UTR-778');
  });

  it('says no payment is needed on Free, and that a chosen plan waits for its money', async () => {
    const free = mount();
    expect(await screen.findByTestId('plan-payment-state')).toHaveTextContent('No payment needed');
    free.unmount();
    mount(planReads(status({ requested_plan: 'SMART', payment_pending: true })));
    expect(await screen.findByTestId('plan-payment-state')).toHaveTextContent('Payment pending');
  });

  it('saves the plan staff choose, which switches nothing on', async () => {
    let held = status();
    const { sent } = mount({
      ...planReads(),
      VenuePlanStatus: () => q({ venuePlanStatus: held }),
      ChooseVenuePlan: () => {
        held = status({ requested_plan: 'BASIC', payment_pending: true });
        return m({ chooseVenuePlan: held });
      },
    });
    const card = await screen.findByTestId('plan-payment-card');
    expect(card).toHaveTextContent('Choosing a plan switches nothing on.');
    await pick(card, 'Plan', 'Basic');
    fireEvent.click(within(card).getByTestId('plan-choose'));
    expect(await screen.findByText('Plan saved')).toBeInTheDocument();
    expect(sentAs(sent, 'ChooseVenuePlan')[0]).toEqual({ input: { venue_id: VENUE, plan: 'BASIC' } });
    await waitFor(() => expect(screen.getByTestId('plan-payment-state')).toHaveTextContent('Payment pending'));
    expect(screen.getByTestId('plan-status')).toHaveTextContent('Free');
  });

  it('shows the server’s reason when the plan could not be saved', async () => {
    const { logger } = mount({ ...planReads(), ChooseVenuePlan: serverError('This venue is closed') });
    fireEvent.click(await screen.findByTestId('plan-choose'));
    expect(await screen.findByText('This venue is closed')).toBeInTheDocument();
    expect(logger.error).toHaveBeenCalledWith('venue-plan', 'choose', expect.anything());
  });

  it('reads the plan again when it could not be loaded', async () => {
    let up = false;
    mount({ ...planReads(), VenuePlanStatus: () => (up ? q({ venuePlanStatus: status() }) : serverError('Down')) });
    expect(await screen.findByTestId('admin-venue-plan-error')).toHaveTextContent('Down');
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('admin-venue-plan')).toBeInTheDocument();
  });
});

describe('AdminVenuePlan: recording money', () => {
  it('is only for the people the server allows', async () => {
    mount(undefined, false);
    expect(await screen.findByTestId('plan-payment-card')).toHaveTextContent('Only platform admins and the onboarding manager can record a payment.');
    expect(screen.queryByTestId('plan-record-open')).toBeNull();
  });

  it('is not offered while nothing can be bought: the highest plan, far from its end', async () => {
    mount(planReads(onSmart({ plan: 'AI_SMART_PLUS', days_left: 300 })));
    await screen.findByTestId('plan-payment-card');
    expect(screen.queryByTestId('plan-record-open')).toBeNull();
  });

  it('records the whole bill for the plan the venue asked for, with its reference', async () => {
    const { sent } = mount({ ...planReads(status({ requested_plan: 'SMART', payment_pending: true })), RecordVenuePlanPayment: m({ recordVenuePlanPayment: { id: 'r-1', status: 'PAID' } }) });
    const dialog = await openRecord();
    expect(within(dialog).getByRole('combobox', { name: 'Plan' })).toHaveTextContent('Smart');
    fillPayment(dialog, '11798.82');
    expect(await screen.findByText('Payment recorded. The plan is on.')).toBeInTheDocument();
    expect(sentAs(sent, 'RecordVenuePlanPayment')[0]).toEqual({
      input: { venue_id: VENUE, plan: 'SMART', method: 'BANK_TRANSFER', amount_paise: 1_179_882, reference: 'UTR-900', note: '' },
    });
    await waitFor(() => expect(screen.queryByTestId('plan-record')).toBeNull());
    expect(sentAs(sent, 'VenuePlanStatus').length).toBeGreaterThan(1);
  });

  it('starts at the cheapest plan when none was asked for, and bills the one picked', async () => {
    const { sent } = mount({
      ...planReads(),
      VenuePlanQuote: (vars) => {
        const { plan } = (vars as { input: { plan: 'BASIC' | 'SMART' } }).input;
        return q({ venuePlanQuote: quote(plan === 'BASIC' ? { plan, price_paise: 499_900, gst_paise: 89_982, total_paise: 589_882 } : { plan }) });
      },
    });
    const dialog = await openRecord();
    expect(within(dialog).getByTestId('plan-bill')).toHaveTextContent('To pay₹5,898.82');
    await pick(dialog, 'Plan', 'Smart');
    await waitFor(() => expect(within(dialog).getByTestId('plan-bill')).toHaveTextContent('To pay₹11,798.82'));
    expect(sentAs(sent, 'VenuePlanQuote').at(-1)).toEqual({ input: { venue_id: VENUE, plan: 'SMART' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('plan-record')).toBeNull());
  });

  it('keeps the form open with the server’s reason when the reference was used before', async () => {
    const { logger } = mount({ ...planReads(status({ requested_plan: 'SMART' })), RecordVenuePlanPayment: serverError('This reference number is already used') });
    const dialog = await openRecord();
    fillPayment(dialog, '11798.82');
    expect(await screen.findByText('This reference number is already used')).toBeInTheDocument();
    expect(screen.getByTestId('plan-record')).toBeInTheDocument();
    expect(logger.error).toHaveBeenCalledWith('venue-plan', 'record', expect.anything());
  });

  it('takes no payment without the server’s bill, and asks for it again', async () => {
    let up = false;
    mount({ ...planReads(), VenuePlanQuote: () => (up ? q({ venuePlanQuote: quote() }) : serverError('No bill')) });
    fireEvent.click(await screen.findByTestId('plan-record-open'));
    expect(await screen.findByTestId('plan-record-bill-error')).toHaveTextContent('No bill');
    expect(screen.queryByTestId('plan-payment-form')).toBeNull();
    up = true;
    fireEvent.click(within(screen.getByTestId('plan-record')).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('plan-payment-form')).toBeInTheDocument();
  });
});

describe('AdminVenuePlan: usage and AI cost', () => {
  it('shows what the venue did and what its AI cost, the cameras at nothing', async () => {
    mount();
    expect(await screen.findByTestId('plan-usage-posBills')).toHaveTextContent('42');
    expect(screen.getByTestId('plan-usage-posSales')).toHaveTextContent('₹12,500');
    expect(screen.getByTestId('plan-usage-visitorsIn')).toHaveTextContent('90');
    expect(screen.getByTestId('plan-ai-camera')).toHaveTextContent('$0.00');
    expect(screen.getByTestId('plan-ai-owner')).toHaveTextContent('$0.0123');
    expect(screen.getByTestId('plan-ai-cost')).toHaveTextContent('Banner · Calls: 3$0.0123');
    expect(screen.getByTestId('plan-ai-cost')).toHaveTextContent('An owner with several venues shows the same amount on each.');
  });

  it('says so when the owner used no paid AI, and keeps two places from a dollar up', async () => {
    const first = mount({ ...planReads(), VenuePlanUsage: q({ venuePlanUsage: usage({ owner_ai: { calls: 0, tokens: 0, cost_usd: 0, by_area: [] } }) }) });
    expect(await screen.findByText('The owner used no paid AI in this period.')).toBeInTheDocument();
    first.unmount();
    mount({ ...planReads(), VenuePlanUsage: q({ venuePlanUsage: usage({ owner_ai: { calls: 900, tokens: 1, cost_usd: 12.345, by_area: [] } }) }) });
    expect(await screen.findByTestId('plan-ai-owner')).toHaveTextContent(/\$12\.3[45]/);
  });

  it('reads the period staff pick', async () => {
    const { sent } = mount();
    await screen.findByTestId('plan-usage-posBills');
    await pick(screen.getByTestId('plan-usage-card'), 'Period', 'Last 90 days');
    await waitFor(() => expect(sentAs(sent, 'VenuePlanUsage')).toHaveLength(2));
    const days = sentAs(sent, 'VenuePlanUsage').map(({ from, to }) => (Date.parse(String(to)) - Date.parse(String(from))) / 86_400_000);
    expect(days).toEqual([30, 90]);
  });

  it('fails on its own, leaving the plan readable, and tries again', async () => {
    let up = false;
    mount({ ...planReads(), VenuePlanUsage: () => (up ? q({ venuePlanUsage: usage() }) : serverError('Too slow')) });
    expect(await screen.findByTestId('plan-usage-error')).toHaveTextContent('Too slow');
    expect(screen.getByTestId('plan-status')).toBeInTheDocument();
    up = true;
    fireEvent.click(within(screen.getByTestId('plan-usage-card')).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('plan-usage-posBills')).toBeInTheDocument();
  });
});

describe('VenuePlanChooser', () => {
  const mountChooser = (answers: Record<string, ScriptedAnswer>) => mountPlans((logger) => <VenuePlanChooser venueId={VENUE} canRecord logger={logger} />, answers);

  it('lets staff pick a plan while onboarding and shows that its money is pending', async () => {
    let held = status();
    mountChooser({
      VenuePlanStatus: () => q({ venuePlanStatus: held }),
      ChooseVenuePlan: () => {
        held = status({ requested_plan: 'SMART', payment_pending: true });
        return m({ chooseVenuePlan: held });
      },
    });
    const card = await screen.findByTestId('plan-payment-card');
    await pick(card, 'Plan', 'Smart');
    fireEvent.click(within(card).getByTestId('plan-choose'));
    await waitFor(() => expect(screen.getByTestId('plan-payment-state')).toHaveTextContent('Payment pending'));
    expect(screen.getByTestId('plan-record-open')).toBeInTheDocument();
  });

  it('says why the plan could not be read, and reads it again', async () => {
    let up = false;
    mountChooser({ VenuePlanStatus: () => (up ? q({ venuePlanStatus: status() }) : serverError('Down')) });
    expect(await screen.findByTestId('venue-plan-chooser-error')).toHaveTextContent('Down');
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('plan-payment-card')).toBeInTheDocument();
  });
});

describe('PlanPrices', () => {
  const mountPrices = (canEdit: boolean, answers: Record<string, ScriptedAnswer> = planReads()) => mountPlans((logger) => <PlanPrices canEdit={canEdit} logger={logger} />, answers);

  it('shows the prices to everyone, and the change only to a Super Admin, never on Free', async () => {
    const reader = mountPrices(false);
    expect(await screen.findByTestId('plan-card-AI_SMART_PLUS')).toHaveTextContent('₹19,999');
    expect(screen.queryByRole('button', { name: 'Change price' })).toBeNull();
    reader.unmount();
    mountPrices(true);
    expect(await screen.findAllByRole('button', { name: 'Change price' })).toHaveLength(3);
    expect(screen.queryByTestId('plan-price-FREE')).toBeNull();
  });

  it('saves a new price in paise and reads the list again', async () => {
    let offers = OFFERS;
    const { sent } = mountPrices(true, {
      ...planReads(),
      VenuePlanList: () => q({ venuePlans: offers }),
      UpdateVenuePlanPrice: () => {
        offers = OFFERS.map((row) => (row.plan === 'BASIC' ? { ...row, annual_price_paise: 599_900 } : row));
        return m({ updateVenuePlanPrice: offers });
      },
    });
    fireEvent.click(await screen.findByTestId('plan-price-BASIC'));
    expect(await screen.findByRole('dialog', { name: 'Change the Basic price' })).toBeInTheDocument();
    const box = screen.getByLabelText(/Yearly price/);
    expect(box).toHaveValue('4999');
    fireEvent.change(box, { target: { value: '5999' } });
    fireEvent.click(screen.getByTestId('plan-price-submit'));
    expect(await screen.findByText('Price changed')).toBeInTheDocument();
    expect(sentAs(sent, 'UpdateVenuePlanPrice')[0]).toEqual({ input: { plan: 'BASIC', annual_price_paise: 599_900 } });
    await waitFor(() => expect(screen.getByTestId('plan-card-BASIC')).toHaveTextContent('₹5,999'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the dialog with the server’s reason when the price was refused, and closes on Cancel and Escape', async () => {
    const { logger } = mountPrices(true, { ...planReads(), UpdateVenuePlanPrice: serverError('Only a Super Admin can change prices') });
    fireEvent.click(await screen.findByTestId('plan-price-SMART'));
    fireEvent.click(await screen.findByTestId('plan-price-submit'));
    expect(await screen.findByText('Only a Super Admin can change prices')).toBeInTheDocument();
    expect(logger.error).toHaveBeenCalledWith('venue-plan', 'price', expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByTestId('plan-price-SMART'));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('waits, then says why when the list cannot be read', async () => {
    const waiting = mountPrices(true, { VenuePlanList: STAY_PENDING });
    expect(screen.getByTestId('plan-prices-loading')).toBeInTheDocument();
    waiting.unmount();
    mountPrices(true, { VenuePlanList: serverError('Prices are down') });
    expect(await screen.findByTestId('plan-prices-error')).toHaveTextContent('Prices are down');
  });
});
