/** Turning a printed card into coins, on a database with transactions as in production: all of it happens, or none. */
import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { coinService } from '@modules/finance/coin/coin.service';
import { PhysicalGiftCardEventModel, PhysicalGiftCardModel, type IPhysicalGiftCard } from '../../physicalGiftCard.model';
import { physicalGiftCardService } from '../../physicalGiftCard.service';

useReplicaSet();

const member = new Types.ObjectId();
const stranger = new Types.ObjectId();
const NUMBER = '123456789';
const PASSCODE = '1111222233334444';
const seed = (over: Partial<IPhysicalGiftCard> = {}) =>
  PhysicalGiftCardModel.create({
    card_number: NUMBER, passcode: PASSCODE, passcode_last4: '4444', coins: 300, batch_id: new Types.ObjectId(),
    created_by: new Types.ObjectId(), expires_at: new Date(Date.now() + 86_400_000), ...over,
  });
const redeem = (who = member) => physicalGiftCardService.redeem('123 456 789', '1111-2222-3333-4444', String(who));
const stored = () => PhysicalGiftCardModel.findOne({ card_number: NUMBER }).lean();
const events = async () => (await PhysicalGiftCardEventModel.find().sort({ _id: 1 }).lean()).map(({ type, coins }) => [type, coins]);
const refused = (reason: string) => ({ extensions: { reason } });

beforeAll(async () => {
  await Promise.all([PhysicalGiftCardModel.init(), PhysicalGiftCardEventModel.init(), CoinTransactionModel.init()]);
});
afterEach(() => jest.restoreAllMocks());

it('pays its coins, and belongs to whoever redeemed it', async () => {
  const { batch_id } = await seed();
  expect(await redeem()).toMatchObject({ coins_added: 300, coin_balance: 300, card: { card_number: NUMBER, status: 'REDEEMED' } });
  expect(await stored()).toMatchObject({ status: 'REDEEMED', redeemed_by_user_id: member, assigned_user_id: member, redeemed_at: expect.any(Date) });
  expect(await PhysicalGiftCardEventModel.find().lean()).toMatchObject([{ type: 'REDEEMED', card_number: NUMBER, batch_id, actor_user_id: member, coins: 300 }]);
});

it('stays whole when its coins cannot be given, and pays once on the next try', async () => {
  await seed({ assigned_user_id: member });
  jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
  await expect(redeem()).rejects.toThrow('ledger down');
  expect(await stored()).toMatchObject({ status: 'ACTIVE', redeemed_by_user_id: null });
  expect(await events()).toEqual([]);
  expect(await redeem()).toMatchObject({ coins_added: 300 });
  expect(await redeem()).toMatchObject({ coins_added: 0, coin_balance: 300 });
  expect(await events()).toEqual([['REDEEMED', 300]]);
});

it('gives the coins an older, interrupted redemption still owes', async () => {
  await seed({ status: 'REDEEMED', redeemed_by_user_id: member, assigned_user_id: member, redeemed_at: new Date() });
  expect(await redeem()).toMatchObject({ coins_added: 300, coin_balance: 300 });
  expect(await events()).toEqual([['REDEEMED', 300]]);
});

it('pays only one of two people who redeem it at the same moment', async () => {
  await seed();
  const answers = await Promise.allSettled([redeem(member), redeem(stranger)]);
  const lost = answers.filter((answer) => answer.status === 'rejected');
  expect(lost).toHaveLength(1);
  // Which refusal it is depends on how far the winner was.
  expect(['ALREADY_REDEEMED', 'OTHER_ACCOUNT']).toContain(lost[0].reason.extensions.reason);
  expect((await coinService.balanceOf(String(member))) + (await coinService.balanceOf(String(stranger)))).toBe(300);
  expect(await events()).toEqual([['REDEEMED', 300]]);
});

it.each(['void', 'removed'])('pays nothing when the card is %s between the check and the redemption', async (how) => {
  const card = await seed();
  const guarded = PhysicalGiftCardModel.findOneAndUpdate.bind(PhysicalGiftCardModel);
  jest.spyOn(PhysicalGiftCardModel, 'findOneAndUpdate').mockImplementationOnce((async (...args: Parameters<typeof guarded>) => {
    if (how === 'void') await PhysicalGiftCardModel.updateOne({ _id: card._id }, { $set: { status: 'VOID' } });
    else await PhysicalGiftCardModel.deleteOne({ _id: card._id });
    return guarded(...args);
  }) as never);
  await expect(redeem()).rejects.toMatchObject(refused('ALREADY_REDEEMED'));
  expect(await coinService.balanceOf(String(member))).toBe(0);
  expect(await events()).toEqual([]);
});

it('says no in the same words for a wrong number and a wrong passcode', async () => {
  await seed();
  await expect(physicalGiftCardService.redeem('987654321', PASSCODE, String(member))).rejects.toMatchObject(refused('MISMATCH'));
  await expect(physicalGiftCardService.redeem(NUMBER, '9999222233334444', String(member))).rejects.toMatchObject(refused('MISMATCH'));
  expect(await events()).toEqual([['REDEEM_FAILED', 0], ['REDEEM_FAILED', 0]]);
  expect(await stored()).toMatchObject({ status: 'ACTIVE' });
});

it.each([
  ['VOID', { status: 'VOID' as const }],
  ['OTHER_ACCOUNT', { assigned_user_id: stranger }],
  ['EXPIRED', { expires_at: new Date(Date.now() - 1000) }],
])('is refused as %s', async (reason, over) => {
  await seed(over);
  await expect(redeem()).rejects.toMatchObject(refused(reason));
  expect(await coinService.balanceOf(String(member))).toBe(0);
});
