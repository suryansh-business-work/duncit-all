/** A gift card on a database that really has transactions, as production does: the card, its coins and the rows change together. */
import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { withTransaction } from '@utils/mongoTransaction';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { coinService } from '@modules/finance/coin/coin.service';
import { GiftCardModel, GiftCardTransactionModel } from '../../giftcard.model';
import { giftcardService, type GiftCardPurchaseFacts } from '../../giftcard.service';

useReplicaSet();

const member = String(new Types.ObjectId());
const facts: GiftCardPurchaseFacts = {
  scope_type: 'SHOP', scope_category_id: null, scope_name: '', scope_image_url: '', scope_image_front_url: '', scope_image_back_url: '',
  design_id: String(new Types.ObjectId()), design_name: 'Diwali', amount: 750, recipient_email: '', recipient_name: '', message: '',
};
const orderId = String(new Types.ObjectId());
const issue = () => withTransaction((session) => giftcardService.issueForPayment({ paymentId: 'pay_txn', purchaserId: member, orderId, facts, session }));
const rows = async (cardId: Types.ObjectId) => (await GiftCardTransactionModel.find({ gift_card_id: cardId }).sort({ _id: 1 }).lean()).map(({ type }) => type);

beforeAll(async () => {
  await Promise.all([GiftCardModel.init(), GiftCardTransactionModel.init(), CoinTransactionModel.init()]);
});
afterEach(() => jest.restoreAllMocks());

it('issues one card when the success of a payment is told twice inside a transaction', async () => {
  const first = await issue();
  const again = await issue();
  expect(String(again._id)).toBe(String(first._id));
  expect({ design: String(first.design_id), order: String(first.order_id) }).toEqual({ design: facts.design_id, order: orderId });
  expect(await rows(first._id)).toEqual(['ISSUE']);
});

it('leaves no card when the row that explains it cannot be written', async () => {
  jest.spyOn(GiftCardTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
  await expect(issue()).rejects.toThrow('ledger down');
  expect(await GiftCardModel.countDocuments()).toBe(0);
});

it('keeps the card whole when its coins cannot be given, and pays it once on the next try', async () => {
  const { _id, code } = await issue();
  jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
  await expect(giftcardService.redeemToCoins(code, member)).rejects.toThrow('ledger down');
  expect(await GiftCardModel.findById(_id).lean()).toMatchObject({ status: 'ACTIVE', balance: 750, redeemed_by_user_id: null });
  expect(await rows(_id)).toEqual(['ISSUE']);
  expect(await coinService.balanceOf(member)).toBe(0);

  expect(await giftcardService.redeemToCoins(code, member)).toMatchObject({ coins_added: 750, coin_balance: 750 });
  expect(await rows(_id)).toEqual(['ISSUE', 'REDEEM']);
});

it('pays a card once when the same person taps redeem several times at once', async () => {
  const { _id, code } = await issue();
  const answers = await Promise.all([1, 2, 3].map(() => giftcardService.redeemToCoins(code, member)));
  expect(answers.map(({ coins_added }) => coins_added).sort((a, b) => a - b)).toEqual([0, 0, 750]);
  expect(await coinService.balanceOf(member)).toBe(750);
  expect(await rows(_id)).toEqual(['ISSUE', 'REDEEM']);
});
