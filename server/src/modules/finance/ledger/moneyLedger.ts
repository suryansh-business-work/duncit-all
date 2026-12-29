import type { ClientSession, Types } from 'mongoose';
import { CoinBalanceModel, CoinTransactionModel, type ICoinBalance, type ICoinTransaction } from '@modules/finance/coin/coin.model';
import { WalletModel, WalletTransactionModel, type IWalletTransaction } from '@modules/finance/wallet/wallet.model';
import { round2 } from '@utils/money';

/**
 * The one door through which a wallet or a coin balance changes. The balance and
 * the ledger row that explains it are written here and nowhere else, so whatever
 * keeps the balances one day has one place to answer. Call it inside
 * `withTransaction` and hand over its session: the two writes stand or fall together.
 */
interface Movement<Row> {
  userId: Types.ObjectId;
  /** Above zero; `type` says which way it goes. */
  amount: number;
  /** What the ledger row says besides the person, the amount and the balance it left. */
  row: Row;
  session: ClientSession | undefined;
}

type WalletMovement = Movement<Pick<IWalletTransaction, 'source' | 'reason'> & Partial<Pick<IWalletTransaction, 'pod_id' | 'release_id' | 'withdrawal_id'>>>;

/** Add money to a wallet, which is made when the person has none yet. */
export async function creditWallet({ userId, amount, row, session, currency }: WalletMovement & { currency?: string }): Promise<void> {
  const wallet = await WalletModel.findOneAndUpdate(
    { user_id: userId },
    { $inc: { balance: amount }, ...(currency ? { $setOnInsert: { currency_symbol: currency } } : {}) },
    { upsert: true, new: true, setDefaultsOnInsert: true, session }
  );
  await WalletTransactionModel.create([{ ...row, user_id: userId, type: 'CREDIT', amount, balance_after: round2(wallet.balance) }], { session });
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
  await WalletTransactionModel.create([{ ...row, user_id: userId, type: 'DEBIT', amount, balance_after: round2(wallet.balance) }], { session });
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
  await CoinTransactionModel.create([{ ...row, user_id: userId, type: 'CREDIT', amount, balance_after: balance.balance }], { session });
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
  await CoinTransactionModel.create([{ ...row, user_id: userId, type: 'DEBIT', amount, balance_after: balance.balance }], { session });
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
  await CoinTransactionModel.create([{ ...row, user_id: userId, type: 'DEBIT', amount: taken, balance_after: held - taken }], { session });
  return taken;
}
