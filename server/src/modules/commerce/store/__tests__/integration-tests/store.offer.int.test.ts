import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { couponService } from '@modules/finance/coupon/coupon.service';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { storeAdminResolvers } from '../../store.admin.resolver';
import { storeAdminOfferService } from '../../store.offer.service';
import { storeResolvers } from '../../store.resolver';
import { StoreOfferContactModel } from '../../storeOffer.model';
import { StoreProductModel } from '../../storeProduct.model';

/** Coupons on show, the first-order popup, and the people who asked for its code. */

const guest = { user: null } as unknown as GraphQLContext;
const operator = { user: { id: new Types.ObjectId().toHexString(), roles: ['ECOMM_STORE_MANAGER'] } } as unknown as GraphQLContext;
const { Query, Mutation } = storeResolvers;
const DAY = 86_400_000;

const coupon = (code: string, over: Record<string, unknown> = {}) => CouponModel.create({ code, discount_pct: 10, scope: 'STORE', show_on_store: true, ...over });
const popup = (over: Record<string, unknown> = {}) =>
  storeAdminOfferService.savePopup({ enabled: true, coupon_code: 'welcome10', delay_seconds: 60, whatsapp_text: 'WhatsApp offers', email_text: 'Email offers', ...over });
const claim = (over: Record<string, unknown> = {}) =>
  Mutation.storeClaimOffer(undefined, { input: { name: 'Asha', contact: '98110 00000', whatsapp_ok: false, email_ok: false, ...over } }, guest);

describe('coupons on show', () => {
  it('lists only live store codes the operator shows, best first', async () => {
    await coupon('TEN');
    await coupon('TWENTY', { discount_pct: 20, new_customers_only: true, valid_until: new Date(Date.now() + DAY) });
    await coupon('PRIVATE', { show_on_store: false });
    await coupon('OFF', { is_active: false });
    await coupon('OVER', { valid_until: new Date(Date.now() - DAY) });
    await coupon('SPENT', { max_uses: 2, used_count: 2 });
    await coupon('PODS', { scope: 'GLOBAL' });
    const shown = await Query.storeCoupons();
    expect(shown.map((c) => c.code)).toEqual(['TWENTY', 'TEN']);
    expect(shown[0]).toMatchObject({ new_customers_only: true, for_all_products: true, products: [], valid_until: expect.any(String) });
  });

  it('shows what a product code is for, and hides one whose products are gone', async () => {
    const bowl = await StoreProductModel.create({ product_name: 'Bowl', sku: 'O-1', unit_cost: 249, inventory_count: 3, status: 'PUBLISHED', store: { slug: 'bowl' } });
    await coupon('BOWL', { product_ids: [bowl._id] });
    await coupon('LOST', { product_ids: [new Types.ObjectId()] });
    expect(await Query.storeCoupons()).toEqual([expect.objectContaining({ code: 'BOWL', for_all_products: false, products: [expect.objectContaining({ title: 'Bowl' })] })]);
  });

  it('keeps the two new switches for store codes only', async () => {
    const input = { code: 'POD5', discount_pct: 5, show_on_store: true, new_customers_only: true };
    expect(await couponService.create({ ...input, scope: 'GLOBAL' })).toMatchObject({ show_on_store: false, new_customers_only: false });
    expect(await couponService.create({ ...input, code: 'PET5', scope: 'STORE' })).toMatchObject({ show_on_store: true, new_customers_only: true });
  });
});

describe('a first-order code', () => {
  const evaluate = (email: string | null) => couponService.evaluate('WELCOME10', null, 500, null, { channel: 'STORE', email });
  const paid = (user_email: string, over: Record<string, unknown> = {}) =>
    PaymentModel.collection.insertOne({ payment_id: user_email, user_email, status: 'SUCCESS', metadata: { source: 'store_checkout' }, ...over } as never);

  it('works for someone new and for someone nobody can name yet', async () => {
    await coupon('WELCOME10', { new_customers_only: true });
    expect(await evaluate('new@duncit.com')).toMatchObject({ ok: true, discount_amount: 50 });
    expect(await evaluate(null)).toMatchObject({ ok: true });
  });

  it('is refused after a store order, but not after a pod booking or a payment that failed', async () => {
    await coupon('WELCOME10', { new_customers_only: true });
    await paid('pod@duncit.com', { metadata: { source: 'pod' } });
    await paid('failed@duncit.com', { status: 'FAILED' });
    await paid('back@duncit.com');
    expect((await evaluate('pod@duncit.com')).ok).toBe(true);
    expect((await evaluate('failed@duncit.com')).ok).toBe(true);
    expect(await evaluate('back@duncit.com')).toMatchObject({ ok: false, message: 'This coupon is only for a first order' });
  });
});

describe('the popup', () => {
  it('is off until an operator switches it on with a code that works', async () => {
    expect(await Query.storeOfferPopup()).toBeNull();
    await expect(popup()).rejects.toThrow('Choose a store coupon that works today');
    await coupon('WELCOME10', { discount_pct: 15 });
    await popup({ body: 'Plus a winter guide.' });
    expect(await Query.storeOfferPopup()).toMatchObject({ discount_pct: 15, delay_seconds: 60, body: 'Plus a winter guide.', whatsapp_text: 'WhatsApp offers', new_customers_only: false });
  });

  it('goes away with its code', async () => {
    const code = await coupon('WELCOME10');
    await popup();
    await CouponModel.updateOne({ _id: code._id }, { $set: { is_active: false } });
    expect(await Query.storeOfferPopup()).toBeNull();
    await expect(claim()).rejects.toThrow('This offer has ended');
  });

  it('gives no code while it is off', async () => {
    await expect(claim()).rejects.toThrow('This offer has ended');
  });

  it.each([
    [{ delay_seconds: 5 }, 'Show the popup after 20 to 600 seconds'],
    [{ gift_url: 'http://a.test/x.pdf' }, 'gift_url must be an https:// address'],
    [{ whatsapp_text: ' ' }, 'Write what the WhatsApp box says'],
    [{ email_text: '' }, 'Write what the email box says'],
    [{ body: 'x'.repeat(161) }, 'body is too long: 160 characters at most'],
  ])('refuses %j', async (over, message) => {
    await expect(popup({ enabled: false, ...over })).rejects.toThrow(message);
  });

  it('is edited by operators only', async () => {
    const input = { enabled: false, coupon_code: '', delay_seconds: 30, whatsapp_text: 'a', email_text: 'b' };
    expect(() => storeAdminResolvers.Mutation.storeSaveOfferPopup(undefined, { input }, guest)).toThrow();
    await storeAdminResolvers.Mutation.storeSaveOfferPopup(undefined, { input }, operator);
    expect(await storeAdminResolvers.Query.storeAdminOfferPopup(undefined, {}, operator)).toMatchObject({ delay_seconds: 30 });
  });
});

describe('asking for the code', () => {
  beforeEach(async () => {
    await coupon('WELCOME10');
    await popup({ gift_label: 'Winter guide', gift_url: 'https://img.duncit.com/guide.pdf' });
  });
  const saved = () => StoreOfferContactModel.find({}).sort({ created_at: 1 }).lean();

  it('gives it without a yes to offers, and records no yes', async () => {
    expect(await claim()).toEqual({ code: 'WELCOME10', discount_pct: 10, gift_label: 'Winter guide', gift_url: 'https://img.duncit.com/guide.pdf' });
    expect(await saved()).toEqual([expect.objectContaining({ contact: '9811000000', phone: '9811000000', whatsapp: null, email_offers: null })]);
  });

  it('keeps a yes with the words agreed to, only for a channel that reaches them', async () => {
    await claim({ contact: '+91 98110-00000', whatsapp_ok: true, email_ok: true });
    await claim({ contact: ' Asha@Duncit.com ', whatsapp_ok: true, email_ok: true });
    const [phone, email] = await saved();
    expect(phone).toMatchObject({ whatsapp: { text: 'WhatsApp offers', at: expect.any(Date) }, email_offers: null });
    expect(email).toMatchObject({ email: 'asha@duncit.com', whatsapp: null, email_offers: { text: 'Email offers' } });
  });

  it('asks once for each contact, and the latest answer stands', async () => {
    await claim({ whatsapp_ok: true });
    await claim({ whatsapp_ok: false });
    expect(await saved()).toEqual([expect.objectContaining({ whatsapp: null })]);
  });

  it('needs a name and a contact that can work', async () => {
    await expect(claim({ name: ' ' })).rejects.toThrow('Enter your name');
    await expect(claim({ contact: '12345' })).rejects.toThrow('Enter a 10-digit mobile number or an email address');
    expect(await saved()).toEqual([]);
  });

  it('lists contacts for operators, filtered to a yes, and forgets one on request', async () => {
    await claim({ whatsapp_ok: true });
    await claim({ contact: 'asha@duncit.com', email_ok: true });
    const table = (agreed?: string) => storeAdminResolvers.Query.storeOfferContactsTable(undefined, { agreed }, operator) as ReturnType<typeof storeAdminOfferService.contactsTable>;
    expect((await table()).total).toBe(2);
    const { rows } = await table('WHATSAPP');
    expect(rows).toEqual([expect.objectContaining({ phone: '9811000000', whatsapp_text: 'WhatsApp offers', whatsapp_agreed_at: expect.any(String), email_agreed_at: null, email_text: '' })]);
    expect((await table('EMAIL')).rows).toEqual([expect.objectContaining({ email: 'asha@duncit.com' })]);
    expect(() => storeAdminResolvers.Query.storeOfferContactsTable(undefined, {}, guest)).toThrow();
    await storeAdminResolvers.Mutation.storeDeleteOfferContact(undefined, { id: rows[0].id }, operator);
    expect((await table()).total).toBe(1);
  });
});
