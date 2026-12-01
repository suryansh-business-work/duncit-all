/**
 * Who reads and who changes coupons, now that the console is Loyalty's: its
 * manager writes, its reading seats look, and nobody loses the access Finance,
 * Admin and Marketing already had.
 */
jest.mock('../../coupon.service', () => ({
  couponService: {
    list: jest.fn(),
    table: jest.fn(),
    getById: jest.fn(),
    stats: jest.fn(),
    redemptionsTable: jest.fn(),
    listForPod: jest.fn(),
    tableForPod: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  },
}));

import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { couponResolvers } from '../../coupon.resolver';
import { couponService } from '../../coupon.service';

type Op = (parent: unknown, args: unknown, ctx: GraphQLContext) => unknown;

const service = jest.mocked(couponService);
const query = couponResolvers.Query as unknown as Record<string, Op>;
const mutation = couponResolvers.Mutation as unknown as Record<string, Op>;

const input = { code: 'SAVE20', discount_pct: 20, scope: 'GLOBAL' };

const READS: [string, unknown, jest.Mock][] = [
  ['coupons', { filter: {} }, service.list as jest.Mock],
  ['couponsTable', { query: { page: 1 } }, service.table as jest.Mock],
  ['coupon', { id: 'c-1' }, service.getById as jest.Mock],
  ['couponStats', { id: 'c-1' }, service.stats as jest.Mock],
  ['couponRedemptionsTable', { id: 'c-1', query: null }, service.redemptionsTable as jest.Mock],
  ['couponsForPod', { pod_id: 'p-1' }, service.listForPod as jest.Mock],
];
const WRITES: [string, unknown, jest.Mock][] = [
  ['createCoupon', { input }, service.create as jest.Mock],
  ['updateCoupon', { id: 'c-1', input }, service.update as jest.Mock],
  ['deleteCoupon', { id: 'c-1' }, service.remove as jest.Mock],
];

const WRITERS = ['SUPER_ADMIN', 'FINANCE_MANAGER', 'LOYALTY_MANAGER', 'MARKETING_MANAGER'];
const REFUSED = ['USER', 'SUPPORT_USER', 'COMMUNICATIONS_MANAGER', 'HOST'];

const run = async (op: Op, args: unknown, roles: string[]) => op({}, args, makeContext({ roles }));
const FORBIDDEN = { message: 'Access Denied', extensions: { code: 'FORBIDDEN' } };

describe('reading coupons', () => {
  describe.each(READS)('%s', (name, args, called) => {
    it.each([...WRITERS, 'FINANCE_USER', 'CITY_ADMIN', 'ZONAL_ADMIN'])('answers %s', async (role) => {
      called.mockResolvedValue('answer');
      await expect(run(query[name], args, [role])).resolves.toBe('answer');
    });

    it.each(REFUSED)('refuses %s', async (role) => {
      await expect(run(query[name], args, [role])).rejects.toMatchObject(FORBIDDEN);
      expect(called).not.toHaveBeenCalled();
    });
  });

  it('leaves the pod page’s offer codes to the writers and the Pods console, not the Loyalty reading seat', async () => {
    await run(query.couponsForPodTable, { pod_id: 'p-1' }, ['LOYALTY_MANAGER']);
    await run(query.couponsForPodTable, { pod_id: 'p-1' }, ['ALL_PODS_ACCESS']);
    expect(service.tableForPod).toHaveBeenCalledTimes(2);
    await expect(run(query.couponsForPodTable, { pod_id: 'p-1' }, ['FINANCE_USER'])).rejects.toMatchObject(FORBIDDEN);
  });
});

describe('changing coupons', () => {
  describe.each(WRITES)('%s', (name, args, called) => {
    it.each(WRITERS)('is done by %s', async (role) => {
      called.mockResolvedValue('saved');
      await expect(run(mutation[name], args, [role])).resolves.toBe('saved');
      expect(called).toHaveBeenCalledTimes(1);
    });

    it.each([...REFUSED, 'FINANCE_USER'])('is refused to %s', async (role) => {
      await expect(run(mutation[name], args, [role])).rejects.toMatchObject(FORBIDDEN);
      expect(called).not.toHaveBeenCalled();
    });
  });

  it('checks the coupon before saving it, whoever sends it', async () => {
    await expect(
      run(mutation.createCoupon, { input: { ...input, discount_pct: 500 } }, ['LOYALTY_MANAGER'])
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(service.create).not.toHaveBeenCalled();
  });

  it('keeps a city admin to their own city: a global code reaches every city', async () => {
    await expect(run(mutation.createCoupon, { input }, ['CITY_ADMIN'])).rejects.toMatchObject({
      message: 'This is outside the city or zone you administer',
      extensions: { code: 'FORBIDDEN' },
    });
    expect(service.create).not.toHaveBeenCalled();
  });
});
