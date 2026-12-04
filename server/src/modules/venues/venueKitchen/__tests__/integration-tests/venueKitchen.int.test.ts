/**
 * A venue's staff order screens against the in-memory database: the owner
 * setting each role's login, the screen signing in with it, what each role's
 * board shows and may do, and every way a screen is signed out. WhatsApp and
 * the URL settings (the guest's status message) are the only seams replaced.
 */
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({
  whatsappService: { send: jest.fn() },
}));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));

import crypto from 'node:crypto';
import type { GraphQLError } from 'graphql';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { decodeAuthUser } from '@context';
import { makeContext } from '@test/harness';
import { EntityChangeLogModel } from '@modules/platform/entityAudit/entityAudit.model';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueFoodOrderModel, type FoodOrderStatus, type FoodPaymentStatus } from '@modules/venues/venueFood/venueFoodOrder.model';
import { KITCHEN_SESSION_ENDED, KITCHEN_SIGN_IN_REFUSED, type VenueKitchenRole } from '../../venueKitchen.constants';
import { venueKitchenResolvers } from '../../venueKitchen.resolver';
import { VenueKitchenLoginModel } from '../../venueKitchenLogin.model';

const { Query, Mutation } = venueKitchenResolvers;
const send = jest.mocked(whatsappService.send);
const urls = jest.mocked(getUrlConfigs);

const PASSWORD = 'tandoor-42';
let seq = 0;

async function makeVenue(name = 'Cafe Uno') {
  const ownerId = new Types.ObjectId().toHexString();
  const venue = await VenueModel.create({
    owner_user_id: new Types.ObjectId(ownerId),
    venue_name: name,
    status: 'APPROVED',
    is_active: true,
    offers_food: true,
  });
  return { venueId: venue._id.toHexString(), ownerId, owner: makeContext({ id: ownerId, roles: ['USER'] }) };
}

type Venue = Awaited<ReturnType<typeof makeVenue>>;

interface SeedOptions {
  status?: FoodOrderStatus;
  payment?: FoodPaymentStatus;
  paidAt?: Date | null;
  createdAt?: Date;
}

async function seedOrder(venue: Venue, options: SeedOptions = {}) {
  seq += 1;
  const order = await VenueFoodOrderModel.create({
    order_no: `FOOD-K${seq}`,
    venue_id: new Types.ObjectId(venue.venueId),
    venue_name: 'Cafe Uno',
    customer_name: 'Asha Rao',
    customer_phone: '9876543210',
    table_label: 'T4',
    note: 'No onion',
    lines: [{ item_id: new Types.ObjectId(), name: 'Paneer Tikka', diet: 'VEG', unit_paise: 24000, quantity: 2, line_paise: 48000 }],
    subtotal_paise: 48000,
    total_paise: 48000,
    currency_symbol: '₹',
    status: options.status ?? 'PLACED',
    payment_status: options.payment ?? 'PAID',
    paid_at: options.paidAt === undefined ? new Date() : options.paidAt,
    razorpay_integration_id: new Types.ObjectId(),
    razorpay_order_id: `order_rzp_${seq}`,
    client_key: `client-key-${seq}-${crypto.randomUUID()}`,
    access_key: 'guest-access-key',
  });
  if (options.createdAt) {
    await VenueFoodOrderModel.collection.updateOne({ _id: order._id }, { $set: { created_at: options.createdAt } });
  }
  return order._id.toHexString();
}

/** What a refused call was refused with. */
async function refusal(run: () => Promise<unknown> | unknown) {
  try {
    await run();
  } catch (error) {
    const refused = error as GraphQLError;
    return { code: refused.extensions?.code, message: refused.message };
  }
  throw new Error('Expected the call to be refused');
}

const setLogin = (venue: Venue, role: VenueKitchenRole, email = `${role.toLowerCase()}@cafe.in`, password = PASSWORD) =>
  Mutation.setVenueKitchenLogin({}, { input: { venue_id: venue.venueId, role, email, password } }, venue.owner);

const signIn = (venue: Venue, role: VenueKitchenRole, email = `${role.toLowerCase()}@cafe.in`, password = PASSWORD) =>
  Mutation.signInVenueKitchen({}, { input: { venue_id: venue.venueId, role, email, password } });

async function screenFor(venue: Venue, role: VenueKitchenRole) {
  await setLogin(venue, role);
  return (await signIn(venue, role)).session;
}

beforeAll(async () => {
  await VenueKitchenLoginModel.init();
  await VenueFoodOrderModel.init();
});

beforeEach(() => {
  send.mockResolvedValue({ status: 'SENT', reason: '', message_id: 'wa-1' });
  urls.mockResolvedValue({ mwebUrl: 'https://app.duncit.test', partnersUrl: 'https://partners.duncit.test' } as Awaited<
    ReturnType<typeof getUrlConfigs>
  >);
});

describe('the owner sets each role’s login', () => {
  it('lists all four roles, unset until saved, and never sends a password back', async () => {
    const venue = await makeVenue();
    expect(await Query.venueKitchenLogins({}, { venue_id: venue.venueId }, venue.owner)).toEqual([
      { role: 'OWNER', email: '', configured: false, last_sign_in_at: null },
      { role: 'MANAGER', email: '', configured: false, last_sign_in_at: null },
      { role: 'CHEF', email: '', configured: false, last_sign_in_at: null },
      { role: 'KITCHEN', email: '', configured: false, last_sign_in_at: null },
    ]);

    const saved = await setLogin(venue, 'CHEF', '  Chef@Cafe.IN ');
    expect(saved).toEqual({ role: 'CHEF', email: 'chef@cafe.in', configured: true, last_sign_in_at: null });
    const stored = await VenueKitchenLoginModel.findOne({ role: 'CHEF' }).select('+password_hash').lean();
    expect(stored?.password_hash).toBeDefined();
    expect(stored?.password_hash).not.toContain(PASSWORD);
    const rows = await Query.venueKitchenLogins({}, { venue_id: venue.venueId }, venue.owner);
    expect(rows.find((row) => row.role === 'CHEF')).toMatchObject({ email: 'chef@cafe.in', configured: true });
    expect(JSON.stringify(rows)).not.toMatch(/password/);
  });

  it('keeps one login per role: saving again changes it instead of adding a second', async () => {
    const venue = await makeVenue();
    await setLogin(venue, 'MANAGER', 'first@cafe.in');
    await setLogin(venue, 'MANAGER', 'second@cafe.in');
    const rows = await VenueKitchenLoginModel.find({ venue_id: venue.venueId, role: 'MANAGER' }).lean();
    expect(rows.map((row) => row.email)).toEqual(['second@cafe.in']);
  });

  it('refuses somebody who neither owns the venue nor edits venues, and anybody signed out', async () => {
    const venue = await makeVenue();
    const stranger = makeContext({ roles: ['USER'] });
    const input = { venue_id: venue.venueId, role: 'CHEF', email: 'chef@cafe.in', password: PASSWORD };
    expect(await refusal(() => Mutation.setVenueKitchenLogin({}, { input }, stranger))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => Query.venueKitchenLogins({}, { venue_id: venue.venueId }, stranger))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => Mutation.removeVenueKitchenLogin({}, { venue_id: venue.venueId, role: 'CHEF' }, stranger))).toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(await refusal(() => Mutation.setVenueKitchenLogin({}, { input }, makeContext(null)))).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('lets a Venues console editor set a login for a venue that calls in', async () => {
    const venue = await makeVenue();
    const editor = makeContext({ roles: ['ALL_VENUES_ACCESS'] });
    const input = { venue_id: venue.venueId, role: 'KITCHEN', email: 'tv@cafe.in', password: PASSWORD };
    expect(await Mutation.setVenueKitchenLogin({}, { input }, editor)).toMatchObject({ role: 'KITCHEN', configured: true });
  });

  it('checks the same rules as the form: a real address, 8 to 100 characters, a known role', async () => {
    const venue = await makeVenue();
    expect(await refusal(() => setLogin(venue, 'CHEF', 'chef@cafe'))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => setLogin(venue, 'CHEF', 'chef@cafe.in', 'x'.repeat(7)))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => setLogin(venue, 'CHEF', 'chef@cafe.in', 'x'.repeat(101)))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => setLogin(venue, 'WAITER' as VenueKitchenRole))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await setLogin(venue, 'CHEF', 'chef@cafe.in', 'x'.repeat(8))).toMatchObject({ configured: true });
    expect(await VenueKitchenLoginModel.countDocuments({ venue_id: venue.venueId })).toBe(1);
  });

  it('writes each change into the venue’s change log with the e-mail, never the password', async () => {
    const venue = await makeVenue();
    await setLogin(venue, 'CHEF', 'chef@cafe.in');
    await Mutation.removeVenueKitchenLogin({}, { venue_id: venue.venueId, role: 'CHEF' }, venue.owner);
    // _id, not created_at: the two rows can land in the same millisecond.
    const rows = await EntityChangeLogModel.find({ entity_id: venue.venueId, field: 'kitchen_screens.CHEF' }).sort({ _id: 1 }).lean();
    expect(rows.map((row) => [row.field_label, row.old_value === '', row.new_value === ''])).toEqual([
      ['Chef Screen Login', true, false],
      ['Chef Screen Login', false, true],
    ]);
    expect(rows[0].new_value).toMatch(/^chef@cafe\.in \(password set /);
    expect(JSON.stringify(rows)).not.toContain(PASSWORD);
  });
});

describe('a screen signs in', () => {
  it('tells the sign-in screen which venue and role it is for, and whether a login is set', async () => {
    const venue = await makeVenue();
    expect(await Query.venueKitchenScreen({}, { venue_id: venue.venueId, role: 'KITCHEN' })).toEqual({
      venue_id: venue.venueId,
      venue_name: 'Cafe Uno',
      role: 'KITCHEN',
      ready: false,
    });
    await setLogin(venue, 'KITCHEN');
    expect(await Query.venueKitchenScreen({}, { venue_id: venue.venueId, role: 'KITCHEN' })).toMatchObject({ ready: true });
    expect(await Query.venueKitchenScreen({}, { venue_id: new Types.ObjectId().toHexString(), role: 'KITCHEN' })).toBeNull();
    expect(await Query.venueKitchenScreen({}, { venue_id: 'not-an-id', role: 'KITCHEN' })).toBeNull();
  });

  it('opens a session with the right e-mail (any case) and password, and stamps the sign-in', async () => {
    const venue = await makeVenue();
    await setLogin(venue, 'CHEF');
    const signed = await signIn(venue, 'CHEF', ' CHEF@cafe.in ');
    expect(signed).toMatchObject({ venue_name: 'Cafe Uno', role: 'CHEF' });
    expect(Date.parse(signed.expires_at)).toBeGreaterThan(Date.now() + 29 * 24 * 3600 * 1000);
    const rows = await Query.venueKitchenLogins({}, { venue_id: venue.venueId }, venue.owner);
    expect(rows.find((row) => row.role === 'CHEF')?.last_sign_in_at).toEqual(expect.any(String));
  });

  it('gives one answer for a wrong password, a wrong e-mail, another role and a role with no login', async () => {
    const venue = await makeVenue();
    await setLogin(venue, 'CHEF');
    const answers = [
      await refusal(() => signIn(venue, 'CHEF', 'chef@cafe.in', 'wrong-password')),
      await refusal(() => signIn(venue, 'CHEF', 'cook@cafe.in')),
      await refusal(() => signIn(venue, 'MANAGER', 'chef@cafe.in')),
      await refusal(() => signIn({ ...venue, venueId: new Types.ObjectId().toHexString() }, 'CHEF')),
    ];
    for (const answer of answers) expect(answer).toEqual({ code: KITCHEN_SIGN_IN_REFUSED, message: 'That e-mail or password is not right' });
  });

  it('mints a session that is never a Duncit account session', async () => {
    const venue = await makeVenue();
    const session = await screenFor(venue, 'OWNER');
    expect(decodeAuthUser(`Bearer ${session}`)).toBeNull();
  });
});

describe('what each role’s board shows', () => {
  it('shows only paid orders still with the kitchen, oldest first, and none of another venue’s', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Cafe Due');
    const older = await seedOrder(venue, { status: 'PREPARING', createdAt: new Date(Date.now() - 20 * 60_000) });
    const newer = await seedOrder(venue);
    await seedOrder(venue, { status: 'SERVED' });
    await seedOrder(venue, { status: 'CANCELLED', payment: 'REFUNDED' });
    await seedOrder(venue, { payment: 'PENDING', paidAt: null });
    await seedOrder(other);
    const board = await Query.venueKitchenBoard({}, { session: await screenFor(venue, 'KITCHEN') });
    expect(board.orders.map((order) => order.id)).toEqual([older, newer]);
    expect(board).toMatchObject({ venue_name: 'Cafe Uno', role: 'KITCHEN', today: null });
    expect(Date.parse(board.server_time)).not.toBeNaN();
  });

  it('keeps money and the guest’s number from the chef and the kitchen TV', async () => {
    const venue = await makeVenue();
    await seedOrder(venue);
    for (const role of ['CHEF', 'KITCHEN'] as const) {
      const [order] = (await Query.venueKitchenBoard({}, { session: await screenFor(venue, role) })).orders;
      expect(order).toMatchObject({ customer_name: 'Asha Rao', customer_phone: null, total: null, table_label: 'T4', note: 'No onion' });
      expect(order.items).toEqual([{ name: 'Paneer Tikka', diet: 'VEG', quantity: 2, line_total: null }]);
    }
  });

  it('shows the manager money and numbers, and the owner today’s sales as well', async () => {
    const venue = await makeVenue();
    await seedOrder(venue);
    await seedOrder(venue, { status: 'SERVED' });
    await seedOrder(venue, { status: 'CANCELLED', payment: 'REFUNDED' });
    const manager = await Query.venueKitchenBoard({}, { session: await screenFor(venue, 'MANAGER') });
    expect(manager.orders[0]).toMatchObject({ customer_phone: '9876543210', total: 480 });
    expect(manager.orders[0].items[0].line_total).toBe(480);
    expect(manager.today).toBeNull();
    const owner = await Query.venueKitchenBoard({}, { session: await screenFor(venue, 'OWNER') });
    // Three paid today, one served; the cancelled one's money went back, so it is not a sale.
    expect(owner.today).toEqual({ orders: 3, served: 1, revenue: 960, currency_symbol: expect.any(String) });
  });

  it('tells each screen which steps it may take, so it draws only those buttons', async () => {
    const venue = await makeVenue();
    const movesFor = async (role: VenueKitchenRole) =>
      (await Query.venueKitchenBoard({}, { session: await screenFor(venue, role) })).moves_to;
    expect(await movesFor('CHEF')).toEqual(['ACCEPTED', 'PREPARING', 'READY']);
    expect(await movesFor('KITCHEN')).toEqual([]);
    for (const role of ['MANAGER', 'OWNER'] as const) {
      expect(await movesFor(role)).toEqual(['ACCEPTED', 'PREPARING', 'READY', 'SERVED']);
    }
  });
});

describe('what each role may do to an order', () => {
  it('lets the chef take an order up to ready, one step at a time, and tells the guest', async () => {
    const venue = await makeVenue();
    const orderId = await seedOrder(venue);
    const session = await screenFor(venue, 'CHEF');
    const moved = await Mutation.moveVenueKitchenOrder({}, { session, order_id: orderId, status: 'ACCEPTED' });
    expect(moved).toMatchObject({ id: orderId, status: 'ACCEPTED', total: null });
    expect(await refusal(() => Mutation.moveVenueKitchenOrder({}, { session, order_id: orderId, status: 'ACCEPTED' }))).toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(await Mutation.moveVenueKitchenOrder({}, { session, order_id: orderId, status: 'PREPARING' })).toMatchObject({ status: 'PREPARING' });
    // The guest hears only when the food is ready, not of each step on the way.
    expect(send).not.toHaveBeenCalled();
    expect(await Mutation.moveVenueKitchenOrder({}, { session, order_id: orderId, status: 'READY' })).toMatchObject({ status: 'READY' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ event: 'VENUE_FOOD_ORDER_READY', destination: '919876543210' }));
  });

  it('keeps serving to the manager and the owner', async () => {
    const venue = await makeVenue();
    const orderId = await seedOrder(venue, { status: 'READY' });
    const chef = await screenFor(venue, 'CHEF');
    expect(await refusal(() => Mutation.moveVenueKitchenOrder({}, { session: chef, order_id: orderId, status: 'SERVED' }))).toMatchObject({
      code: 'FORBIDDEN',
    });
    const manager = await screenFor(venue, 'MANAGER');
    expect(await Mutation.moveVenueKitchenOrder({}, { session: manager, order_id: orderId, status: 'SERVED' })).toMatchObject({
      status: 'SERVED',
      total: 480,
    });
    expect((await VenueFoodOrderModel.findById(orderId).lean())?.served_at).toBeInstanceOf(Date);
  });

  it('lets the kitchen TV move nothing, and no screen cancel', async () => {
    const venue = await makeVenue();
    const orderId = await seedOrder(venue);
    const tv = await screenFor(venue, 'KITCHEN');
    expect(await refusal(() => Mutation.moveVenueKitchenOrder({}, { session: tv, order_id: orderId, status: 'ACCEPTED' }))).toMatchObject({
      code: 'FORBIDDEN',
    });
    const owner = await screenFor(venue, 'OWNER');
    expect(await refusal(() => Mutation.moveVenueKitchenOrder({}, { session: owner, order_id: orderId, status: 'CANCELLED' }))).toMatchObject({
      code: 'FORBIDDEN',
    });
    expect((await VenueFoodOrderModel.findById(orderId).lean())?.status).toBe('PLACED');
  });

  it('answers another venue’s order as not found', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Cafe Due');
    const theirs = await seedOrder(other);
    const session = await screenFor(venue, 'OWNER');
    expect(await refusal(() => Mutation.moveVenueKitchenOrder({}, { session, order_id: theirs, status: 'ACCEPTED' }))).toMatchObject({
      code: 'NOT_FOUND',
    });
    expect((await VenueFoodOrderModel.findById(theirs).lean())?.status).toBe('PLACED');
  });
});

describe('a screen is signed out', () => {
  const ended = { code: KITCHEN_SESSION_ENDED };

  it('when the owner changes the role’s password', async () => {
    const venue = await makeVenue();
    const session = await screenFor(venue, 'CHEF');
    await setLogin(venue, 'CHEF', 'chef@cafe.in', 'a-new-password');
    expect(await refusal(() => Query.venueKitchenBoard({}, { session }))).toMatchObject(ended);
    // The new password opens a fresh session.
    const fresh = (await signIn(venue, 'CHEF', 'chef@cafe.in', 'a-new-password')).session;
    expect((await Query.venueKitchenBoard({}, { session: fresh })).role).toBe('CHEF');
  });

  it('when the owner removes the role’s login', async () => {
    const venue = await makeVenue();
    const session = await screenFor(venue, 'MANAGER');
    expect(await Mutation.removeVenueKitchenLogin({}, { venue_id: venue.venueId, role: 'MANAGER' }, venue.owner)).toEqual({
      role: 'MANAGER',
      email: '',
      configured: false,
      last_sign_in_at: null,
    });
    expect(await refusal(() => Query.venueKitchenBoard({}, { session }))).toMatchObject(ended);
    expect(await refusal(() => signIn(venue, 'MANAGER'))).toMatchObject({ code: KITCHEN_SIGN_IN_REFUSED });
  });

  it('when the session is forged, expired, empty, or a Duncit account token', async () => {
    const venue = await makeVenue();
    const session = await screenFor(venue, 'CHEF');
    const secret = `${process.env.JWT_SECRET || 'dev-secret'}:venue_kitchen_session`;
    const { lid, sv } = jwt.decode(session) as { lid: string; sv: number };
    const expired = jwt.sign({ purpose: 'venue_kitchen_session', lid, sv }, secret, { expiresIn: -10 });
    const forged = jwt.sign({ purpose: 'venue_kitchen_session', lid, sv }, 'someone-elses-secret');
    const member = jwt.sign({ id: new Types.ObjectId().toHexString(), roles: ['USER'] }, process.env.JWT_SECRET || 'dev-secret');
    for (const bad of [expired, forged, member, '', `${session}x`]) {
      expect(await refusal(() => Query.venueKitchenBoard({}, { session: bad }))).toMatchObject(ended);
    }
  });
});
