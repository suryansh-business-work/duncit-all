import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { logs } from '@observability/log';
import { computeQuote } from '@modules/finance/payment/payment.service';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { invoiceDataForPayment } from '@modules/finance/payment/payment.invoice';
import { FinanceSettingsModel } from '../../finance.model';
import { financeResolvers } from '../../finance.resolver';

/**
 * Finance → Default Deductions → GST registration: an unregistered business
 * charges no GST, so the switch decides the tax on every new bill, the rate
 * every client previews, and whether an invoice is a tax invoice.
 */
const as = (roles: string[]) => ({ user: { id: new Types.ObjectId().toHexString(), roles } }) as unknown as GraphQLContext;
const finance = as(['FINANCE_MANAGER']);
const GSTIN = '27AAAAA0000A1Z5';

const read = (ctx: GraphQLContext) => financeResolvers.Query.gstRegistration(undefined, undefined, ctx);
const update = (ctx: GraphQLContext, input: { registered: unknown; gstin?: unknown }) =>
  financeResolvers.Mutation.updateGstRegistration(undefined, { input }, ctx);
const publicRate = () => financeResolvers.Query.publicFinanceSettings();
const updateSettings = (input: Record<string, unknown>) =>
  financeResolvers.Mutation.updateFinanceSettings(undefined, { input }, finance);

const seedSettings = (extra: Record<string, unknown> = {}) =>
  FinanceSettingsModel.collection.insertOne({ singleton_key: 'finance', gst_pct: 18, business_gstin: '', updated_at: new Date(), ...extra });

describe('GST registration', () => {
  it('reads a settings document from before the switch as registered at 18%, flagging the missing GSTIN', async () => {
    await seedSettings();
    expect(await read(finance)).toMatchObject({
      registered: true,
      gstin: '',
      gst_pct: 18,
      effective_gst_pct: 18,
      collecting_without_gstin: true,
    });
    expect(await publicRate()).toMatchObject({ gst_pct: 18, gst_registered: true, product_gst_rates: [0, 0.25, 1.5, 3, 5, 18, 40] });
  });

  it('switches off: new bills and every client charge 0% GST, and the rate and GSTIN are kept', async () => {
    await seedSettings({ business_gstin: GSTIN });
    const info = jest.spyOn(logs.server, 'info');

    expect(await update(finance, { registered: false })).toMatchObject({
      registered: false,
      gstin: GSTIN,
      gst_pct: 18,
      effective_gst_pct: 0,
      collecting_without_gstin: false,
    });
    expect(await publicRate()).toMatchObject({ gst_pct: 0, gst_registered: false });
    expect(await computeQuote(1180)).toMatchObject({ gst_pct: 0, gst_amount: 0, subtotal: 1180, total: 1180 });
    expect(info).toHaveBeenCalledWith(
      'finance-settings',
      'gstRegistration',
      expect.objectContaining({
        before: { registered: true, gstin: GSTIN, gst_pct: 18 },
        after: { registered: false, gstin: GSTIN, gst_pct: 18 },
      })
    );
    info.mockRestore();
  });

  it('reads a legacy document charging 0% with no GSTIN as not registered, charging nothing as before', async () => {
    await seedSettings({ gst_pct: 0 });
    expect(await read(finance)).toMatchObject({ registered: false, effective_gst_pct: 0, collecting_without_gstin: false });
    expect(await publicRate()).toMatchObject({ gst_pct: 0, gst_registered: false });
  });

  it('sets the rate with the switch, and refuses a rate outside 0 to 50 or not a number', async () => {
    await seedSettings({ gst_pct: 0 });
    expect(await update(finance, { registered: true, gstin: GSTIN, gst_pct: 18 })).toMatchObject({
      registered: true,
      gst_pct: 18,
      effective_gst_pct: 18,
    });
    for (const gst_pct of [-1, 51, '18', Number.NaN]) {
      await expect(update(finance, { registered: true, gst_pct })).rejects.toThrow('GST must be a percent from 0 to 50');
    }
    expect(await read(finance)).toMatchObject({ gst_pct: 18 });
  });

  it('creates the settings document when none exists yet', async () => {
    expect(await update(finance, { registered: true, gstin: GSTIN, gst_pct: 5 })).toMatchObject({
      registered: true,
      gstin: GSTIN,
      effective_gst_pct: 5,
    });
  });

  it('switches on with a GSTIN typed in lower case, storing it upper-cased, and charges the rate again', async () => {
    await seedSettings({ gst_registered: false });
    expect(await update(finance, { registered: true, gstin: ' 27aaaaa0000a1z5 ' })).toMatchObject({
      registered: true,
      gstin: GSTIN,
      effective_gst_pct: 18,
    });
    expect(await FinanceSettingsModel.findOne({ singleton_key: 'finance' }).lean()).toMatchObject({
      gst_registered: true,
      business_gstin: GSTIN,
    });
    expect(await computeQuote(1180)).toMatchObject({ gst_pct: 18, gst_amount: 180, subtotal: 1000 });
  });

  it('refuses to switch on without a valid GSTIN, changing nothing', async () => {
    await seedSettings({ gst_registered: false });
    for (const gstin of [undefined, '', '27AAAAA0000A1Z']) {
      await expect(update(finance, { registered: true, gstin })).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    expect(await read(finance)).toMatchObject({ registered: false, gstin: '' });
  });

  it('refuses a malformed GSTIN even while switching off, and a non-boolean switch', async () => {
    await seedSettings();
    await expect(update(finance, { registered: false, gstin: 'nope' })).rejects.toThrow('Enter a valid 15-character GSTIN');
    await expect(update(finance, { registered: 'yes' })).rejects.toThrow('Choose whether Duncit is GST-registered');
    expect(await read(finance)).toMatchObject({ registered: true });
  });

  it('is read by finance roles and set by finance admins only', async () => {
    await seedSettings();
    for (const ctx of [as(['USER']), as(['VENUE_OWNER']), { user: null } as unknown as GraphQLContext]) {
      await expect(read(ctx)).rejects.toThrow();
      await expect(update(ctx, { registered: false })).rejects.toThrow();
    }
    expect(await read(finance)).toMatchObject({ registered: true });
  });
});

describe('the GSTIN on the general settings form', () => {
  it('is stored upper-cased when valid', async () => {
    await seedSettings({ gst_registered: false });
    expect(await updateSettings({ business_gstin: '27aaaaa0000a1z5' })).toMatchObject({ business_gstin: GSTIN });
  });

  it('refuses a malformed one and a blank one while GST is on', async () => {
    await seedSettings({ gst_registered: true, business_gstin: GSTIN });
    await expect(updateSettings({ business_gstin: '12345' })).rejects.toThrow('Enter a valid 15-character GSTIN');
    await expect(updateSettings({ business_gstin: '' })).rejects.toThrow('Turn off GST registration');
    expect(await read(finance)).toMatchObject({ gstin: GSTIN });
  });
});

describe('the GST rate on the general settings form', () => {
  it('is saved through the registration, which logs it, and never turns GST on', async () => {
    await seedSettings({ gst_registered: false, gst_pct: 5, business_gstin: GSTIN });
    const info = jest.spyOn(logs.server, 'info');
    expect(await updateSettings({ gst_pct: 18, platform_fee_pct: 6 })).toMatchObject({ platform_fee_pct: 6 });
    expect(await read(finance)).toMatchObject({ registered: false, gst_pct: 18, effective_gst_pct: 0 });
    expect(info).toHaveBeenCalledWith(
      'finance-settings',
      'gstRegistration',
      expect.objectContaining({ after: { registered: false, gstin: GSTIN, gst_pct: 18 } })
    );
    info.mockRestore();
  });

  it('keeps a document from before the switch unregistered when a rate is typed with no GSTIN', async () => {
    await seedSettings({ gst_pct: 0 });
    await updateSettings({ gst_pct: 18 });
    expect(await read(finance)).toMatchObject({ registered: false, effective_gst_pct: 0 });
  });

  it('writes nothing when the form sends the same rate back', async () => {
    await seedSettings({ gst_pct: 18 });
    const info = jest.spyOn(logs.server, 'info');
    await updateSettings({ gst_pct: 18, platform_fee_pct: 6 });
    expect(info).not.toHaveBeenCalledWith('finance-settings', 'gstRegistration', expect.anything());
    expect(await read(finance)).toMatchObject({ registered: true, collecting_without_gstin: true });
    info.mockRestore();
  });

  it('refuses a new rate while GST is on without a GSTIN, and accepts it with one', async () => {
    await seedSettings({ gst_registered: true });
    await expect(updateSettings({ gst_pct: 12 })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await updateSettings({ gst_pct: 12, business_gstin: GSTIN });
    expect(await read(finance)).toMatchObject({ registered: true, gst_pct: 12, gstin: GSTIN });
  });
});

describe('the customer invoice', () => {
  const payment = (gst_pct: number, gst_amount: number) =>
    PaymentModel.create({
      payment_id: `gst-${new Types.ObjectId().toHexString()}`,
      user_id: new Types.ObjectId(),
      user_name: 'Buyer',
      user_email: 'buyer@x.com',
      billing: { name: 'Buyer Co', gstin: '29BBBBB1111B1Z5' },
      subtotal: 1180 - gst_amount,
      gst_pct,
      gst_amount,
      total: 1180,
      status: 'SUCCESS',
    });

  it('is a tax invoice with both GSTINs when the bill was charged GST', async () => {
    await seedSettings({ gst_registered: true, business_gstin: GSTIN, invoice_label: 'TAX INVOICE' });
    const data = await invoiceDataForPayment(await payment(18, 180), { paymentMethod: 'Razorpay' });
    expect(data).toMatchObject({
      invoice_label: 'TAX INVOICE',
      business_gstin: GSTIN,
      customer_gstin: '29BBBBB1111B1Z5',
      gst_pct: 18,
    });
  });

  it('is a plain invoice with no GSTIN when the bill was charged no GST, whatever the switch says now', async () => {
    await seedSettings({ gst_registered: true, business_gstin: GSTIN, invoice_label: 'TAX INVOICE' });
    const data = await invoiceDataForPayment(await payment(0, 0), { paymentMethod: 'Razorpay' });
    expect(data).toMatchObject({ invoice_label: 'INVOICE', business_gstin: '', gst_pct: 0 });
    expect(data.customer_gstin).toBeUndefined();
  });
});
