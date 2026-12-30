import { Types, type ClientSession } from 'mongoose';
import { CoinBalanceModel, CoinTransactionModel, type ICoinBalance, type ICoinTransaction } from '@modules/finance/coin/coin.model';
import { GiftCardModel, GiftCardTransactionModel, type IGiftCard, type IGiftCardTransaction } from '@modules/finance/giftcard/giftcard.model';
import { WalletModel, WalletTransactionModel, type IWallet, type IWalletTransaction } from '@modules/finance/wallet/wallet.model';
import { COINS, GIFT_CARD, WALLET } from '@services/financeDb/financeDb.ledger';
import { decidedBalance, writeTogether } from '@services/financeDb/financeDb.together';
import { round2 } from '@utils/money';

/**
 * The one door through which a wallet, a coin balance or a gift card's value changes. The balance and
 * the ledger row that explains it are written here and nowhere else, so whatever
 * keeps the balances one day has one place to answer. Call it inside
 * `withTransaction` and hand over its session: the two writes stand or fall together.
 *
 * PostgreSQL gets the same movement in the same moment while its switch is on
 * (see `writeTogether`), under the id of the ledger row. When it is also the one
 * that decides, the balances people see are PostgreSQL's too.
 */
interface Movement<Row> {
  userId: Types.ObjectId;
  /** Above zero; `type` says which way it goes. */
  amount: number;
  /** What the ledger row says besides the person, the amount and the balance it left. */
  row: Row;
  session: ClientSession | undefined;
}

type Way = 'CREDIT' | 'DEBIT';

async function explainWallet({ userId, amount, row, session, floor }: WalletMovement & { floor?: number }, type: Way, balance: number): Promise<void> {
  const id = new Types.ObjectId();
  const balanceAfter = round2(balance);
  await WalletTransactionModel.create([{ ...row, _id: id, user_id: userId, type, amount, balance_after: balanceAfter }], { session });
  await writeTogether(session, WALLET, { id, owner: userId, direction: type, amount, source: row.source, balanceAfter, floor });
}

async function explainCoins({ userId, amount, row, session }: CoinMovement, type: Way, balanceAfter: number): Promise<void> {
  const id = new Types.ObjectId();
  await CoinTransactionModel.create([{ ...row, _id: id, user_id: userId, type, amount, balance_after: balanceAfter }], { session });
  await writeTogether(session, COINS, { id, owner: userId, direction: type, amount, source: row.source, balanceAfter });
}

type WalletMovement = Movement<Pick<IWalletTransaction, 'source' | 'reason'> & Partial<Pick<IWalletTransaction, 'pod_id' | 'release_id' | 'withdrawal_id'>>>;

/** A person's wallet, made when there is none yet. */
export async function walletOf(userId: Types.ObjectId, currency: string): Promise<IWallet> {
  const wallet = await WalletModel.findOneAndUpdate(
    { user_id: userId },
    { $setOnInsert: { balance: 0, currency_symbol: currency } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  wallet.balance = (await decidedBalance(WALLET, userId)) ?? wallet.balance;
  return wallet;
}

/** A person's coins; null when they never had any. */
export async function coinsOf(userId: Types.ObjectId): Promise<ICoinBalance | null> {
  const coins = await CoinBalanceModel.findOne({ user_id: userId });
  if (coins) coins.balance = (await decidedBalance(COINS, userId)) ?? coins.balance;
  return coins;
}

/** Add money to a wallet, which is made when the person has none yet. */
export async function creditWallet({ userId, amount, row, session, currency }: WalletMovement & { currency?: string }): Promise<void> {
  const wallet = await WalletModel.findOneAndUpdate(
    { user_id: userId },
    { $inc: { balance: amount }, ...(currency ? { $setOnInsert: { currency_symbol: currency } } : {}) },
    { upsert: true, new: true, setDefaultsOnInsert: true, session }
  );
  await explainWallet({ userId, amount, row, session }, 'CREDIT', wallet.balance);
}

/**
 * Take money out of a wallet, or answer false and change nothing: when it holds
 * less than the amount, or less than `floor`. The balance is part of the filter,
 * so two requests at once can never both take the same money.
 */
export async function debitWallet({ userId, amount, row, session, floor }: WalletMovement & { floor: number }): Promise<boolean> {
  const wallet = await WalletModel.findOneAndUpdate(
    { user_id: userId, balance: { $gte: Math.max(amount, floor) } },
    { $inc: { balance: -amount } },
    { new: true, session }
  );
  if (!wallet) return false;
  await explainWallet({ userId, amount, row, session, floor }, 'DEBIT', wallet.balance);
  return true;
}

type CoinMovement = Movement<Pick<ICoinTransaction, 'source' | 'reason'> & Partial<ICoinTransaction>>;

/** Add coins. `earned` also counts them as earned; coins handed back were earned before. */
export async function creditCoins({ userId, amount, row, session, earned }: CoinMovement & { earned: boolean }): Promise<ICoinBalance> {
  const balance = await CoinBalanceModel.findOneAndUpdate(
    { user_id: userId },
    { $inc: { balance: amount, lifetime_earned: earned ? amount : 0 } },
    { upsert: true, new: true, setDefaultsOnInsert: true, session }
  );
  await explainCoins({ userId, amount, row, session }, 'CREDIT', balance.balance);
  return balance;
}

/** Take exactly this many coins, or answer null and change nothing when fewer are held. The guard is in the filter, as for a wallet. */
export async function debitCoins({ userId, amount, row, session }: CoinMovement): Promise<ICoinBalance | null> {
  const balance = await CoinBalanceModel.findOneAndUpdate(
    { user_id: userId, balance: { $gte: amount } },
    { $inc: { balance: -amount } },
    { new: true, session }
  );
  if (!balance) return null;
  await explainCoins({ userId, amount, row, session }, 'DEBIT', balance.balance);
  return balance;
}

/** Take up to this many coins, never below zero. Answers how many were taken; none leaves no row to explain. */
export async function debitCoinsUpTo({ userId, amount, row, session }: CoinMovement): Promise<number> {
  const before = await CoinBalanceModel.findOneAndUpdate(
    { user_id: userId },
    [{ $set: { balance: { $max: [0, { $subtract: ['$balance', amount] }] } } }],
    { new: false, projection: { balance: 1 }, session }
  ).lean();
  const held = before?.balance ?? 0;
  const taken = Math.min(Math.floor(held), amount);
  if (taken <= 0) return 0;
  await explainCoins({ userId, amount: taken, row, session }, 'DEBIT', held - taken);
  return taken;
}

type GiftCardRow = Pick<IGiftCardTransaction, 'user_id' | 'type' | 'source' | 'balance_after' | 'payment_id'>;

/**
 * The row of a gift card's movement, once: a card is issued once and emptied
 * once. It is looked for first, because a duplicate the index refuses would end
 * the transaction this runs in.
 */
async function explainGiftCard(card: IGiftCard, row: GiftCardRow, session: ClientSession | undefined): Promise<void> {
  if (await GiftCardTransactionModel.exists({ gift_card_id: card._id, source: row.source }).session(session ?? null)) return;
  const id = new Types.ObjectId();
  const { initial_amount: amount } = card;
  await GiftCardTransactionModel.create([{ ...row, _id: id, gift_card_id: card._id, code: card.code, amount }], { session });
  await writeTogether(session, GIFT_CARD, { id, owner: card._id, direction: row.type, amount, source: row.source, balanceAfter: row.balance_after });
}

/** The row that says a card was issued. A card an earlier, interrupted run left without one gets it here. */
export const explainIssue = (card: IGiftCard, session: ClientSession | undefined): Promise<void> =>
  explainGiftCard(card, { user_id: card.purchaser_user_id, type: 'ISSUE', source: 'PURCHASE', balance_after: card.initial_amount, payment_id: card.payment_id }, session);

/** Make a card that holds its whole value. */
export async function issueGiftCard(values: Omit<Partial<IGiftCard>, 'balance' | 'status'> & { initial_amount: number }, session: ClientSession | undefined): Promise<IGiftCard> {
  const [card] = await GiftCardModel.create([{ ...values, balance: values.initial_amount, status: 'ACTIVE' }], { session });
  await explainIssue(card, session);
  return card;
}

/** The row that says a card was emptied by this person. */
export const explainRedeem = (card: IGiftCard, userId: Types.ObjectId, session: ClientSession | undefined): Promise<void> =>
  explainGiftCard(card, { user_id: userId, type: 'REDEEM', source: 'REDEEM_TO_COINS', balance_after: 0, payment_id: null }, session);

/**
 * Empty a card for one person, or answer null and change nothing when it is not
 * active any more. The guard is in the filter: of two people with the same code only one gets it.
 */
export async function redeemGiftCard(code: string, userId: Types.ObjectId, session: ClientSession | undefined): Promise<IGiftCard | null> {
  const now = new Date();
  const card = await GiftCardModel.findOneAndUpdate(
    { code, status: 'ACTIVE', expires_at: { $gt: now } },
    { $set: { status: 'REDEEMED', balance: 0, redeemed_by_user_id: userId, redeemed_at: now } },
    { new: true, session }
  );
  if (card) await explainRedeem(card, userId, session);
  return card;
}
