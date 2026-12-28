import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { withTransaction } from '@utils/mongoTransaction';
import { UserModel } from '@modules/access/user/user.model';
import { runCoinExpirySweep } from '../../coin.expiry';
import { CoinBalanceModel, CoinTransactionModel } from '../../coin.model';
import { coinService } from '../../coin.service';

/** The coin ledger on a database that really has transactions — as production does. */
useReplicaSet();

const uid = () => String(new Types.ObjectId());
const admin = uid();
const balanceOf = (userId: string) => coinService.balanceOf(userId);
const rowsOf = (userId: string) => CoinTransactionModel.find({ user_id: new Types.ObjectId(userId) }).lean();
const failLedgerOnce = () =>
  jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);

async function seedUser() {
  const user = await UserModel.create({ auth: { email: `${uid()}@x.com` }, profile: { first_name: 'Coin', last_name: 'User' } });
  return String(user._id);
}
const grant = (userId: string, coins: number) =>
  coinService.adminAdjust({ userId, adminId: admin, direction: 'GRANT', coins, reason: 'Goodwill credit' });

afterEach(() => jest.restoreAllMocks());

describe('a balance never moves without its ledger row', () => {
  it('gives nothing when a hand-typed grant fails, so typing it again grants it once', async () => {
    const user = await seedUser();
    failLedgerOnce();

    await expect(grant(user, 500)).rejects.toThrow('ledger down');
    expect(await balanceOf(user)).toBe(0);

    expect(await grant(user, 500)).toMatchObject({ balance: 500, applied: 500 });
    expect(await rowsOf(user)).toHaveLength(1);
  });

  it('takes nothing when a hand-typed deduction fails', async () => {
    const user = await seedUser();
    await grant(user, 500);
    failLedgerOnce();

    await expect(
      coinService.adminAdjust({ userId: user, adminId: admin, direction: 'DEDUCT', coins: 200, reason: 'Wrong grant' })
    ).rejects.toThrow('ledger down');
    expect(await balanceOf(user)).toBe(500);
  });

  it('pays a gift card once when its first credit failed', async () => {
    const user = uid();
    const redeem = () => coinService.creditForGiftCard({ userId: user, giftCardId: 'gc1', coins: 300, reason: 'Gift card' });
    failLedgerOnce();

    await expect(redeem()).rejects.toThrow('ledger down');
    expect(await redeem()).toBe(300);
    expect(await redeem()).toBe(0);
    expect(await balanceOf(user)).toBe(300);
  });

  it('takes a reward back once when the first try failed, and answers the same after', async () => {
    const user = await seedUser();
    await grant(user, 100);
    const revoke = () =>
      coinService.revokeEarnForBackout({ userId: user, backoutId: 'b1', paymentId: 'PAY-R', coins: 40, reason: 'Backout' });
    failLedgerOnce();

    await expect(revoke()).rejects.toThrow('ledger down');
    expect(await balanceOf(user)).toBe(100);
    expect(await revoke()).toBe(40);
    expect(await revoke()).toBe(40);
    expect(await balanceOf(user)).toBe(60);
  });

  it('leaves a lapsed lot for the next sweep when expiring it fails', async () => {
    const user = uid();
    await CoinBalanceModel.create({ user_id: new Types.ObjectId(user), balance: 50, lifetime_earned: 50 });
    await CoinTransactionModel.create({
      user_id: new Types.ObjectId(user),
      type: 'CREDIT',
      amount: 50,
      balance_after: 50,
      source: 'ADMIN_GRANT',
      expires_at: new Date(Date.now() - 1000),
      remaining: 50,
    });
    failLedgerOnce();

    expect(await runCoinExpirySweep()).toBe(0);
    expect(await balanceOf(user)).toBe(50);
    expect(await runCoinExpirySweep()).toBe(50);
    expect(await balanceOf(user)).toBe(0);
  });
});

describe('coins that are not there', () => {
  const lapsedLot = (user: string) =>
    CoinTransactionModel.create({
      user_id: new Types.ObjectId(user),
      type: 'CREDIT',
      amount: 50,
      balance_after: 50,
      source: 'ADMIN_GRANT',
      expires_at: new Date(Date.now() - 1000),
      remaining: 50,
    });

  it('are not taken back for a backout, and leave no row about nothing', async () => {
    const user = await seedUser();
    expect(await coinService.revokeEarnForBackout({ userId: user, backoutId: 'b0', paymentId: 'PAY-0', coins: 40, reason: 'Backout' })).toBe(0);
    expect(await rowsOf(user)).toEqual([]);
  });

  it('do not expire, though their lot is closed', async () => {
    const user = uid();
    const lot = await lapsedLot(user);
    expect(await runCoinExpirySweep()).toBe(0);
    expect((await CoinTransactionModel.findById(lot._id))?.remaining).toBe(0);
    expect(await rowsOf(user)).toHaveLength(1);
  });

  it('do not expire when they were spent a moment before', async () => {
    const user = uid();
    await CoinBalanceModel.create({ user_id: new Types.ObjectId(user), balance: 80, lifetime_earned: 80 });
    const lot = await lapsedLot(user);
    const claim = CoinTransactionModel.findOneAndUpdate.bind(CoinTransactionModel);
    const spent = jest.spyOn(CoinTransactionModel, 'findOneAndUpdate').mockImplementationOnce(((...args: Parameters<typeof claim>) => {
      spent.mockRestore();
      return { lean: () => CoinTransactionModel.updateOne({ _id: lot._id }, { $set: { remaining: 0 } }).then(() => claim(...args).lean()) };
    }) as never);
    expect(await runCoinExpirySweep()).toBe(0);
    expect(await balanceOf(user)).toBe(80);
  });
});

describe('one event moves coins once', () => {
  it('when the same reward arrives twice together', async () => {
    const user = uid();
    const credit = () => coinService.creditForGiftCard({ userId: user, giftCardId: 'gc2', coins: 100, reason: 'Gift card' });

    const paid = await Promise.all([credit(), credit()]);

    expect(paid.sort((a, b) => a - b)).toEqual([0, 100]);
    expect(await balanceOf(user)).toBe(100);
    expect(await rowsOf(user)).toHaveLength(1);
  });

  it('when a checkout is finalized again inside a transaction of its own', async () => {
    const user = await seedUser();
    await grant(user, 100);
    const spend = (session?: Parameters<typeof coinService.redeemForPayment>[0]['session']) =>
      coinService.redeemForPayment({ userId: user, paymentId: 'PAY-S', coins: 30, reason: 'Pod', session });
    const giveBack = (session?: Parameters<typeof coinService.refundForBackout>[0]['session']) =>
      coinService.refundForBackout({ userId: user, backoutId: 'b9', paymentId: 'PAY-S', coins: 30, reason: 'Backout', session });

    expect(await withTransaction(spend)).toBe(true);
    expect(await withTransaction(spend)).toBe(true);
    expect(await balanceOf(user)).toBe(70);
    expect(await withTransaction(giveBack)).toBe(30);
    expect(await withTransaction(giveBack)).toBe(0);
    expect(await balanceOf(user)).toBe(100);
  });

  it('and is undone with the sale it belongs to', async () => {
    const user = await seedUser();
    await grant(user, 100);

    await expect(
      withTransaction(async (session) => {
        await coinService.redeemForPayment({ userId: user, paymentId: 'PAY-U', coins: 30, reason: 'Pod', session });
        throw new Error('no seat left');
      })
    ).rejects.toThrow('no seat left');

    expect(await balanceOf(user)).toBe(100);
    expect(await rowsOf(user)).toEqual([expect.objectContaining({ source: 'ADMIN_GRANT', remaining: 100 })]);
  });
});
