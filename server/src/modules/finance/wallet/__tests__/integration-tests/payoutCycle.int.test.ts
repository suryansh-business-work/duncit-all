const setupGaps = jest.fn();
jest.mock('@modules/finance/payout/razorpayX.gateway', () => ({
  ...jest.requireActual('@modules/finance/payout/razorpayX.gateway'),
  payoutSetupGaps: () => setupGaps(),
}));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { UserChangeLogModel } from '@modules/access/userAudit/userAudit.model';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { requestIdentity } from '@observability/requestIdentity';
import { WalletModel } from '../../wallet.model';
import { walletResolvers } from '../../wallet.resolver';

/**
 * A person's own payout cycle and Finance › User Payout Cycles, through the
 * resolvers: who may read and change what, what the change log keeps, and what
 * the Finance list shows for each person.
 */

type Op = (parent: unknown, args: unknown, ctx: GraphQLContext) => Promise<any>;
const query = walletResolvers.Query as unknown as Record<string, Op>;
const mutation = walletResolvers.Mutation as unknown as Record<string, Op>;

let seq = 0;
const seedUser = (extra: Record<string, unknown> = {}) =>
  UserModel.create({
    auth: { email: `p${++seq}@x.com`, phone: { extension: '+91', number: `90000000${String(seq).padStart(2, '0')}` } },
    profile: { first_name: `Person${seq}`, last_name: 'K', city: 'Lucknow' },
    ...extra,
  });

const as = (roles: string[], extra: Record<string, unknown> = {}) => makeContext({ roles, ...extra } as never);
/** Run as a request from `actorId`, so the change log names its author. */
const inRequest = <T>(actorId: string, fn: () => Promise<T>) => requestIdentity.run({ user: { id: actorId, roles: [] } }, fn);

beforeEach(async () => {
  setupGaps.mockResolvedValue([]);
  await FinanceSettingsModel.create({ host_payout_mode: 'WEEKLY', venue_payout_mode: 'IMMEDIATE', payout_day_of_week: 1, payout_time: '18:00' });
});

describe('setMyPayoutCycle', () => {
  it('saves the signed-in person’s own cycle, logged as their own change', async () => {
    const me = await seedUser({ metadata: { role_keys: ['HOST'] } });
    const wallet = await inRequest(String(me._id), () =>
      mutation.setMyPayoutCycle(null, { mode: 'MONTH_END' }, as(['HOST'], { id: String(me._id) }))
    );
    expect(wallet).toMatchObject({ payout_mode: 'MONTH_END', payout_mode_choice: 'MONTH_END', default_payout_mode: 'WEEKLY' });
    const log = await UserChangeLogModel.findOne({ user_id: me._id, field: 'finance.payout_mode' }).lean();
    expect(log).toMatchObject({ field_label: 'Payout Cycle', new_value: 'MONTH_END', actor_type: 'USER' });
  });

  it('refuses a cycle that does not exist, and a caller who is not signed in', async () => {
    const me = await seedUser();
    await expect(mutation.setMyPayoutCycle(null, { mode: 'DAILY' }, as(['USER'], { id: String(me._id) }))).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', field: 'mode' },
    });
    await expect(mutation.setMyPayoutCycle(null, { mode: 'WEEKLY' }, makeContext(null))).rejects.toThrow();
    expect((await UserModel.findById(me._id).lean())?.finance?.payout_mode ?? null).toBeNull();
  });
});

describe('setUserPayoutCycle', () => {
  it('lets Finance change someone’s cycle with a reason the change log keeps', async () => {
    const host = await seedUser({ metadata: { role_keys: ['HOST'] } });
    const finance = await seedUser();
    const result = await inRequest(String(finance._id), () =>
      mutation.setUserPayoutCycle(
        null,
        { user_id: String(host._id), mode: 'IMMEDIATE', reason: '  Asked on a support call  ' },
        as(['FINANCE_MANAGER'], { id: String(finance._id) })
      )
    );
    expect(result).toEqual({ user_id: String(host._id), payout_mode_choice: 'IMMEDIATE' });
    const logs = await UserChangeLogModel.find({ user_id: host._id }).lean();
    expect(logs.map((l) => [l.field, l.new_value, l.actor_type])).toEqual(
      expect.arrayContaining([
        ['finance.payout_mode', 'IMMEDIATE', 'ADMIN'],
        ['finance.payout_mode_reason', 'Asked on a support call', 'ADMIN'],
      ])
    );

    // null puts them back on Duncit's default.
    await mutation.setUserPayoutCycle(null, { user_id: String(host._id), mode: null, reason: 'Back to default' }, as(['SUPER_ADMIN']));
    expect((await UserModel.findById(host._id).lean())?.finance).toMatchObject({ payout_mode: null, payout_mode_reason: 'Back to default' });
  });

  it('needs a Finance writer, a reason, a real person — and a city admin’s own city', async () => {
    const host = await seedUser();
    const args = { user_id: String(host._id), mode: 'WEEKLY', reason: 'r' };
    for (const roles of [['HOST'], ['FINANCE_USER'], ['USER']]) {
      await expect(mutation.setUserPayoutCycle(null, args, as(roles))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    }
    await expect(mutation.setUserPayoutCycle(null, { ...args, reason: '   ' }, as(['FINANCE_MANAGER']))).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', field: 'reason' },
    });
    await expect(mutation.setUserPayoutCycle(null, { ...args, reason: 'x'.repeat(301) }, as(['FINANCE_MANAGER']))).rejects.toMatchObject({
      extensions: { field: 'reason' },
    });
    await expect(
      mutation.setUserPayoutCycle(null, { ...args, user_id: String(new Types.ObjectId()) }, as(['FINANCE_MANAGER']))
    ).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(mutation.setUserPayoutCycle(null, { ...args, user_id: 'nope' }, as(['FINANCE_MANAGER']))).rejects.toMatchObject({
      extensions: { code: 'NOT_FOUND' },
    });

    await expect(mutation.setUserPayoutCycle(null, args, as(['CITY_ADMIN'], { assigned_city: 'Delhi' }))).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
    await expect(mutation.setUserPayoutCycle(null, args, as(['CITY_ADMIN'], { assigned_city: 'Lucknow' }))).resolves.toMatchObject({
      payout_mode_choice: 'WEEKLY',
    });
  });
});

describe('myPayoutAccounts', () => {
  it('lists only the caller’s verified accounts, masked', async () => {
    const me = await seedUser();
    const other = await seedUser();
    await UserVerificationModel.create({
      user_id: me._id,
      type: 'BANK_ACCOUNT',
      status: 'APPROVED',
      bank: { payout_method: 'UPI', account_holder_name: 'Me K', upi_id: 'meera@okicici' },
    });
    await UserVerificationModel.create({
      user_id: other._id,
      type: 'BANK_ACCOUNT',
      status: 'APPROVED',
      bank: { payout_method: 'UPI', account_holder_name: 'Other', upi_id: 'other@upi' },
    });
    const accounts = await query.myPayoutAccounts(null, {}, as(['USER'], { id: String(me._id) }));
    expect(accounts).toEqual([
      {
        id: expect.stringMatching(/^USER:/),
        source: 'USER',
        label: 'Me K',
        payout_method: 'UPI',
        account_holder_name: 'Me K',
        destination_masked: 'me***@okicici',
      },
    ]);
    await expect(query.myPayoutAccounts(null, {}, makeContext(null))).rejects.toThrow();
  });
});

describe('userPayoutCyclesTable', () => {
  it('lists everyone who can be paid, with their cycle, balance and bank check', async () => {
    const host = await seedUser({ metadata: { role_keys: ['HOST'] } });
    const owner = await seedUser({ metadata: { role_keys: ['VENUE_OWNER'] }, finance: { payout_mode: 'MONTH_END', payout_mode_reason: 'Asked' } });
    const funded = await seedUser();
    const member = await seedUser();
    await WalletModel.create({ user_id: funded._id, balance: 750, currency_symbol: '₹' });
    await WalletModel.create({ user_id: member._id, balance: 0, currency_symbol: '₹' });
    await UserVerificationModel.create({
      user_id: host._id,
      type: 'BANK_ACCOUNT',
      status: 'APPROVED',
      bank: { payout_method: 'IMPS', account_holder_name: 'H', account_number: '123456789012', ifsc_code: 'HDFC0001234' },
    });
    await UserVerificationModel.create({ user_id: funded._id, type: 'BANK_ACCOUNT', status: 'PENDING', bank: null });
    setupGaps.mockResolvedValue(['RAZORPAYX_ACCOUNT_NUMBER']);

    const page = await query.userPayoutCyclesTable(null, { query: { sort_by: 'created_at', sort_dir: 'asc' } }, as(['FINANCE_USER']));
    expect(page).toMatchObject({ total: 3, page: 1, currency_symbol: '₹', setup_missing: ['RAZORPAYX_ACCOUNT_NUMBER'] });
    const byId = new Map(page.rows.map((r: { user_id: string }) => [r.user_id, r]));
    expect(byId.has(String(member._id))).toBe(false);
    expect(byId.get(String(host._id))).toMatchObject({
      withdrawer_role: 'HOST',
      payout_mode: 'WEEKLY',
      payout_mode_choice: null,
      balance: 0,
      bank_verification: 'APPROVED',
      bank_destination: 'XXXXXXXX9012 · HDFC0001234',
      phone: expect.stringMatching(/^\+9190/),
    });
    expect(byId.get(String(owner._id))).toMatchObject({
      withdrawer_role: 'VENUE_OWNER',
      payout_mode: 'MONTH_END',
      payout_mode_choice: 'MONTH_END',
      default_payout_mode: 'IMMEDIATE',
      payout_mode_reason: 'Asked',
      bank_verification: 'NOT_STARTED',
      bank_destination: '',
    });
    expect(byId.get(String(funded._id))).toMatchObject({ balance: 750, bank_verification: 'PENDING', bank_destination: '' });

    const chosen = await query.userPayoutCyclesTable(
      null,
      { query: { filters: [{ field: 'payout_mode_choice', op: 'eq', value: 'MONTH_END' }] } },
      as(['FINANCE_MANAGER'])
    );
    expect(chosen.rows.map((r: { user_id: string }) => r.user_id)).toEqual([String(owner._id)]);
    const found = await query.userPayoutCyclesTable(null, { query: { search: host.auth.email } }, as(['SUPER_ADMIN']));
    expect(found.rows.map((r: { user_id: string }) => r.user_id)).toEqual([String(host._id)]);
  });

  it('names an older record with no name or email "Unnamed" and shows its phone saved without an extension', async () => {
    // An older record, saved before a first name and a phone extension were required.
    const { insertedId } = await UserModel.collection.insertOne({ auth: { phone: { number: '9888877777' } }, profile: {} });
    const bare = { _id: insertedId };
    await WalletModel.create({ user_id: bare._id, balance: 120, currency_symbol: '₹' });
    // And one with no phone at all, on a cycle of their own saved without a reason.
    const noPhone = await UserModel.collection.insertOne({ auth: { email: 'lee@x.com' }, profile: { first_name: 'Lee' }, finance: { payout_mode: 'MONTH_END' } });
    const page = await query.userPayoutCyclesTable(null, {}, as(['FINANCE_USER']));
    expect(page.rows).toHaveLength(2);
    expect(page.rows).toContainEqual(
      expect.objectContaining({ user_id: String(noPhone.insertedId), name: 'Lee', email: 'lee@x.com', phone: '', payout_mode: 'MONTH_END', payout_mode_reason: '', balance: 0 })
    );
    expect(page.rows).toContainEqual(
      expect.objectContaining({
        user_id: String(bare._id),
        name: 'Unnamed',
        email: '',
        phone: '9888877777',
        withdrawer_role: 'HOST',
        payout_mode: 'WEEKLY',
        payout_mode_reason: '',
        balance: 120,
      })
    );
  });

  it('is Finance’s to read only', async () => {
    await expect(query.userPayoutCyclesTable(null, {}, as(['HOST']))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});
