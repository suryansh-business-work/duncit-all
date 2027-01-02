/**
 * Timed offers against the database: a coupon that ends, sent once with an
 * inbox row and a countdown push, shown on the member's Coupons screen, and
 * refused at checkout to anyone it was not sent to or once it has ended.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { couponService } from '../../coupon.service';
import { couponResolvers } from '../../coupon.resolver';
import { CouponModel } from '../../coupon.model';
import { listMyCoupons } from '../../myCoupons';
import { timedOfferResolvers } from '../../timedOffer.resolver';
import { timedOfferService } from '../../timedOffer.service';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { UserModel } from '@modules/access/user/user.model';
import * as pushGateway from '@modules/engagement/notification/notification.push';
import { NotificationModel } from '@modules/engagement/notification/notification.model';
import * as pushPreference from '@modules/content/marketingConsent/pushPreference.service';
import { PushPreferenceModel } from '@modules/content/marketingConsent/pushPreference.model';
import { logs } from '@observability/log';

const HOUR = 3_600_000;

let phones: jest.SpyInstance;
let browsers: jest.SpyInstance;
let logError: jest.SpyInstance;

beforeEach(() => {
  jest.spyOn(pushGateway, 'ensureVapid').mockResolvedValue(undefined);
  phones = jest.spyOn(pushGateway, 'pushToAppPhones').mockImplementation(async (_m, ids, _app, platform) =>
    platform === 'ANDROID' ? ids.map((user_id) => ({ user_id, device: 'ANDROID', accepted: true }) as never) : []
  );
  browsers = jest.spyOn(pushGateway, 'pushToBrowsers').mockResolvedValue([]);
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
});

afterEach(() => jest.restoreAllMocks());

let seq = 0;
const person = (over: Record<string, unknown> = {}) => {
  seq += 1;
  return UserModel.create({
    auth: { email: `offer${seq}@example.test`, phone: { extension: '+91', number: `98000${String(10000 + seq)}` } },
    profile: { first_name: 'Test', last_name: `${seq}` },
    metadata: { status: 'ACTIVE' },
    ...over,
  });
};

const input = (over: Record<string, unknown> = {}) => ({
  request_key: 'request-1234',
  title: 'Book your pod, get 10% off',
  message: 'Pick any pod and save 10%.',
  duration_minutes: 120,
  audience: 'ALL' as const,
  location_id: null,
  member_ids: null,
  ...over,
});
const couponOf = (over: Record<string, unknown> = {}) => ({
  code: 'POD10',
  description: 'Book your pod, get 10% off',
  discount_pct: 10,
  scope: 'GLOBAL' as const,
  pod_id: null,
  valid_from: null,
  valid_until: null,
  max_uses: null,
  per_user_limit: 1,
  min_order_amount: 0,
  is_active: true,
  ...over,
});
const admin = new Types.ObjectId().toString();
const send = (over: Record<string, unknown> = {}, coupon: Record<string, unknown> = {}) =>
  timedOfferService.send(input(over), couponOf(coupon), admin);
const ctx = (roles: string[] | null, id = admin) => ({ user: roles ? { id, roles } : null }) as never;

describe('sending a timed offer', () => {
  it('creates the coupon and tells every active member once, with a countdown', async () => {
    const [a, b] = await Promise.all([person(), person()]);
    const before = Date.now();
    const offer = await send();

    expect(offer).toMatchObject({ code: 'POD10', audience: 'ALL', recipient_count: 2, delivered_count: 2, is_running: true, used_count: 0 });
    expect(new Date(offer.expires_at as string).getTime()).toBeGreaterThanOrEqual(before + 2 * HOUR);
    const [message, ids, app] = phones.mock.calls[0];
    expect(ids.sort()).toEqual([String(a._id), String(b._id)].sort());
    expect(app).toBe('DUNCIT');
    expect(message).toMatchObject({ tag: `timed-offer:${offer.id}`, link_url: '/coupons?code=POD10', urgent: true });
    expect(message.body).toContain('Code POD10. Valid till');
    const deadline = new Date(offer.expires_at as string).getTime();
    expect(message.data).toEqual({ countdown_until: deadline, countdown_urgent_at: deadline - HOUR });
    // The inbox row is silent: the countdown push above is the only push.
    expect(await NotificationModel.findOne({ link_url: '/coupons?code=POD10' }).lean()).toMatchObject({ silent: true, scope: 'GLOBAL' });

    expect(await send()).toEqual(offer);
    expect(phones).toHaveBeenCalledTimes(2);
    expect(await CouponModel.countDocuments()).toBe(1);
  });

  it('does not push to a member who switched promotional push off', async () => {
    const [a, b] = await Promise.all([person(), person()]);
    await PushPreferenceModel.create({ user_id: b._id, promotional: false });
    const offer = await send();

    expect(phones.mock.calls[0][1]).toEqual([String(a._id)]);
    expect(browsers.mock.calls[0][1]).toEqual([String(a._id)]);
    expect(offer).toMatchObject({ recipient_count: 2, delivered_count: 1 });
  });

  it('keeps a code for chosen members to the active ones among them', async () => {
    const [chosen, gone, other] = await Promise.all([person(), person({ metadata: { status: 'INACTIVE' } }), person()]);
    const offer = await send({ audience: 'MEMBERS', member_ids: [String(chosen._id), String(gone._id)] });

    expect(offer.recipient_count).toBe(1);
    expect((await couponService.evaluate('POD10', null, 500, String(chosen._id))).ok).toBe(true);
    await expect(couponService.evaluate('POD10', null, 500, String(other._id))).resolves.toMatchObject({
      ok: false,
      message: 'This coupon was sent to other members',
    });
    expect((await couponService.evaluate('POD10', null, 500, null)).ok).toBe(false);

    const listed = (userId?: string) =>
      couponResolvers.Query.availableCouponsForPod(null, {}, ctx(userId ? ['USER'] : null, userId));
    expect((await listed(String(chosen._id))).map((c) => c.code)).toEqual(['POD10']);
    expect(await listed(String(other._id))).toEqual([]);
    expect(await listed()).toEqual([]);
  });

  it('reaches one city only, and refuses the code once it has ended', async () => {
    const city = new Types.ObjectId();
    const [local] = await Promise.all([person({ profile: { first_name: 'L', assigned_city: city } }), person()]);
    const offer = await send({ audience: 'CITY', location_id: String(city) });

    expect(offer).toMatchObject({ audience: 'CITY', recipient_count: 1 });
    await CouponModel.updateOne({ code: 'POD10' }, { $set: { valid_until: new Date(Date.now() - 1000) } });
    await expect(couponService.evaluate('POD10', null, 500, String(local._id))).resolves.toMatchObject({
      ok: false,
      message: 'Coupon has expired',
    });
  });

  it('refuses an audience with nobody in it', async () => {
    await expect(send({ audience: 'MEMBERS', member_ids: [String(new Types.ObjectId())] })).rejects.toThrow(
      'Nobody matches this audience'
    );
    expect(await CouponModel.countDocuments()).toBe(0);
  });

  it('refuses a code that already exists, or that the database refuses as a duplicate', async () => {
    await person();
    await couponService.create(couponOf());
    await expect(send()).rejects.toThrow('A coupon with this code already exists');

    jest.spyOn(couponService, 'create').mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }));
    await expect(send({}, { code: 'OTHER10' })).rejects.toThrow('A coupon with this code already exists');
    jest.spyOn(couponService, 'create').mockRejectedValueOnce(new Error('database down'));
    await expect(send({}, { code: 'OTHER10' })).rejects.toThrow('database down');
    expect(phones).not.toHaveBeenCalled();
  });

  it('answers a second press that raced the first with the first send', async () => {
    await person();
    const create = couponService.create.bind(couponService);
    jest.spyOn(couponService, 'create').mockImplementationOnce(async (coupon, extra) => {
      await create(coupon, extra);
      throw new GraphQLError('A coupon with this code already exists');
    });

    await expect(send()).resolves.toMatchObject({ code: 'POD10', delivered_count: 0 });
    expect(phones).not.toHaveBeenCalled();
  });

  it('takes the code back when nobody can be told about it', async () => {
    await person();
    jest.spyOn(pushPreference, 'promotionalPushOff').mockRejectedValueOnce(new Error('preferences unreadable'));

    await expect(send()).rejects.toThrow('preferences unreadable');
    expect(await CouponModel.countDocuments()).toBe(0);
    expect(await NotificationModel.countDocuments()).toBe(0);
    expect(logError).toHaveBeenCalledWith('timedOffer', 'announce', expect.objectContaining({ code: 'POD10' }));
  });
});

describe('the console table and the resolvers', () => {
  it('lists sent offers only, with whether each still runs', async () => {
    await person();
    await couponService.create(couponOf({ code: 'PLAIN' }));
    await send();
    await send({ request_key: 'request-5678' }, { code: 'ENDED' });
    await CouponModel.updateOne({ code: 'ENDED' }, { $set: { valid_until: null, is_active: false } });

    const page = await timedOfferResolvers.Query.timedOffersTable(null, { query: { sort_by: 'code', sort_dir: 'asc' } }, ctx(['FINANCE_USER']));

    expect(page.total).toBe(2);
    expect(page.rows.map((row) => [row.code, row.is_running, row.expires_at === null])).toEqual([
      ['ENDED', false, true],
      ['POD10', true, false],
    ]);
  });

  it('sends for a loyalty seat, holding the code to the coupon rules', async () => {
    await person();
    const args = { input: { ...input(), code: 'pod10', discount_pct: 10 } };

    await expect(timedOfferResolvers.Mutation.sendTimedOffer(null, args, ctx(['LOYALTY_MANAGER']))).resolves.toMatchObject({
      code: 'POD10',
    });
    await expect(timedOfferResolvers.Mutation.sendTimedOffer(null, args, ctx(['FINANCE_USER']))).rejects.toThrow();
    await expect(timedOfferResolvers.Mutation.sendTimedOffer(null, args, ctx(null))).rejects.toThrow();
    expect(() => timedOfferResolvers.Query.timedOffersTable(null, {}, ctx(['USER']))).toThrow();
    expect(() => timedOfferResolvers.Query.myCoupons(null, null, ctx(null))).toThrow();
  });

  it.each([
    ['a discount over 100', { discount_pct: 101 }],
    ['a code with spaces', { code: 'NO SPACES' }],
    ['no title', { title: ' ' }],
    ['a title too long', { title: 'x'.repeat(66) }],
    ['a message too long', { message: 'x'.repeat(161) }],
    ['no time to run', { duration_minutes: 0 }],
    ['more than 30 days', { duration_minutes: 30 * 24 * 60 + 1 }],
    ['a city audience with no city', { audience: 'CITY' }],
    ['a members audience with nobody', { audience: 'MEMBERS', member_ids: [] }],
    ['a member id that is not one', { audience: 'MEMBERS', member_ids: ['nope'] }],
  ])('refuses %s', async (_name, over) => {
    const args = { input: { ...input(), code: 'POD10', discount_pct: 10, ...over } };

    await expect(timedOfferResolvers.Mutation.sendTimedOffer(null, args, ctx(['SUPER_ADMIN']))).rejects.toThrow(
      'Validation failed'
    );
    expect(await CouponModel.countDocuments()).toBe(0);
  });
});

describe("a member's coupons", () => {
  it('lists the codes usable now, with the seconds an ending one has left', async () => {
    const me = await person();
    const userId = String(me._id);
    const inAnHour = new Date(Date.now() + HOUR);
    const past = new Date(Date.now() - HOUR);
    await CouponModel.create([
      { code: 'FOREVER', discount_pct: 5, scope: 'GLOBAL', description: null },
      { code: 'MINE', discount_pct: 20, scope: 'GLOBAL', member_only: true, member_ids: [me._id], valid_until: inAnHour },
      { code: 'THEIRS', discount_pct: 20, scope: 'GLOBAL', member_only: true, member_ids: [new Types.ObjectId()] },
      { code: 'ENDED', discount_pct: 20, scope: 'GLOBAL', valid_until: past },
      { code: 'LATER', discount_pct: 20, scope: 'GLOBAL', valid_from: inAnHour },
      { code: 'OFF', discount_pct: 20, scope: 'GLOBAL', is_active: false },
      { code: 'STOREONLY', discount_pct: 20, scope: 'STORE' },
      { code: 'GONE', discount_pct: 20, scope: 'GLOBAL', max_uses: 1, used_count: 1 },
      { code: 'USEDBYME', discount_pct: 20, scope: 'GLOBAL', per_user_limit: 1 },
      { code: 'ONCEMORE', discount_pct: 10, scope: 'GLOBAL', per_user_limit: 2, max_uses: 9, description: 'Twice each' },
    ]);
    for (const [i, coupon_code] of ['USEDBYME', 'ONCEMORE'].entries()) {
      await PaymentModel.create({
        payment_id: `pay-${i}`, user_id: me._id, user_name: 'Test', user_email: 'a@example.test',
        subtotal: 100, total: 90, coupon_code, status: 'SUCCESS',
      });
    }

    const mine = await listMyCoupons(userId);

    expect(mine.map((c) => c.code)).toEqual(['MINE', 'ONCEMORE', 'FOREVER']);
    expect(mine[0].expires_in_seconds).toBeGreaterThan(3590);
    expect(mine[2]).toMatchObject({ description: '', offer_title: null, offer_message: null });
    expect(mine[1]).toMatchObject({ description: 'Twice each', valid_until: null, expires_in_seconds: null, offer_title: null });
  });

  it('names the offer a code came as', async () => {
    const me = await person();
    await send();

    await expect(timedOfferResolvers.Query.myCoupons(null, null, ctx(['USER'], String(me._id)))).resolves.toEqual([
      expect.objectContaining({ code: 'POD10', offer_title: 'Book your pod, get 10% off', offer_message: 'Pick any pod and save 10%.' }),
    ]);
  });
});
