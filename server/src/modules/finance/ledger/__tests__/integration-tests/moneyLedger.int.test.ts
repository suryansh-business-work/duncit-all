/** The one door through which balances change: the balance and its row always say the same. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Types } from 'mongoose';
import { CoinBalanceModel, CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { WalletModel, WalletTransactionModel } from '@modules/finance/wallet/wallet.model';
import { creditCoins, creditWallet, debitCoins, debitCoinsUpTo, debitWallet } from '../../moneyLedger';

const userId = new Types.ObjectId();
const session = undefined;
const paid = { source: 'POD_COMPLETION', reason: 'Dog walk', release_id: 'REL-1' } as const;
const taken = { source: 'WITHDRAWAL', reason: 'Withdrawal requested', withdrawal_id: 'wd_1' } as const;
const given = { source: 'ADMIN_GRANT', reason: 'Goodwill' } as const;
const spent = { source: 'PAYMENT_REDEEM', reason: 'Used on a pod', payment_id: 'DPAY-1' } as const;
const wallet = () => WalletModel.findOne({ user_id: userId }).lean();
const coins = () => CoinBalanceModel.findOne({ user_id: userId }).lean();
const walletRows = () => WalletTransactionModel.find({ user_id: userId }).sort({ _id: 1 }).lean();
const coinRows = () => CoinTransactionModel.find({ user_id: userId }).sort({ _id: 1 }).lean();

describe('a wallet', () => {
  it('is made by its first credit, and keeps its own currency after that', async () => {
    await creditWallet({ userId, amount: 100.1, row: paid, currency: '$', session });
    await creditWallet({ userId, amount: 0.2, row: { source: 'WITHDRAWAL_REVERSAL', reason: 'Back' }, currency: '€', session });
    await creditWallet({ userId, amount: 1, row: { source: 'WITHDRAWAL_REVERSAL', reason: 'Back again' }, session });
    expect(await wallet()).toMatchObject({ currency_symbol: '$' });
    expect(await walletRows()).toMatchObject([
      { ...paid, type: 'CREDIT', amount: 100.1, balance_after: 100.1 },
      { type: 'CREDIT', amount: 0.2, balance_after: 100.3 },
      { type: 'CREDIT', amount: 1, balance_after: 101.3 },
    ]);
  });

  it('gives what it holds, and not a paisa more', async () => {
    await creditWallet({ userId, amount: 500, row: paid, session });
    expect(await debitWallet({ userId, amount: 500.01, floor: 0, row: taken, session })).toBe(false);
    expect(await debitWallet({ userId, amount: 100, floor: 501, row: taken, session })).toBe(false);
    expect(await walletRows()).toHaveLength(1);
    expect(await debitWallet({ userId, amount: 499.5, floor: 500, row: taken, session })).toBe(true);
    expect(await wallet()).toMatchObject({ balance: 0.5 });
    expect((await walletRows())[1]).toMatchObject({ ...taken, type: 'DEBIT', amount: 499.5, balance_after: 0.5 });
  });

  it('nobody has gives nothing', async () => {
    expect(await debitWallet({ userId, amount: 1, floor: 0, row: taken, session })).toBe(false);
    expect(await wallet()).toBeNull();
  });

  it('pays only one of two requests for the same money', async () => {
    await creditWallet({ userId, amount: 100, row: paid, session });
    const answers = await Promise.all([1, 2, 3].map(() => debitWallet({ userId, amount: 100, floor: 0, row: taken, session })));
    expect(answers.filter(Boolean)).toHaveLength(1);
    expect(await wallet()).toMatchObject({ balance: 0 });
    expect(await walletRows()).toHaveLength(2);
  });
});

describe('coins', () => {
  it('are counted as earned only when they were', async () => {
    expect(await creditCoins({ userId, amount: 30, row: given, earned: true, session })).toMatchObject({ balance: 30, lifetime_earned: 30 });
    expect(await creditCoins({ userId, amount: 5, row: { source: 'PAYMENT_REFUND', reason: 'Back' }, earned: false, session })).toMatchObject({ balance: 35, lifetime_earned: 30 });
    expect(await coinRows()).toMatchObject([
      { ...given, type: 'CREDIT', amount: 30, balance_after: 30 },
      { source: 'PAYMENT_REFUND', type: 'CREDIT', amount: 5, balance_after: 35 },
    ]);
  });

  it('are taken exactly or not at all', async () => {
    await creditCoins({ userId, amount: 30, row: given, earned: true, session });
    expect(await debitCoins({ userId, amount: 31, row: spent, session })).toBeNull();
    expect(await coins()).toMatchObject({ balance: 30 });
    expect(await debitCoins({ userId, amount: 30, row: spent, session })).toMatchObject({ balance: 0, lifetime_earned: 30 });
    expect((await coinRows())[1]).toMatchObject({ ...spent, type: 'DEBIT', amount: 30, balance_after: 0 });
    expect(await coinRows()).toHaveLength(2);
  });

  it('are taken back as far as they are still held', async () => {
    const expired = { source: 'COIN_EXPIRY', reason: 'Unused coins expired' } as const;
    expect(await debitCoinsUpTo({ userId, amount: 10, row: expired, session })).toBe(0);
    await creditCoins({ userId, amount: 30, row: given, earned: true, session });
    expect(await debitCoinsUpTo({ userId, amount: 10, row: expired, session })).toBe(10);
    expect(await debitCoinsUpTo({ userId, amount: 50, row: expired, session })).toBe(20);
    expect(await debitCoinsUpTo({ userId, amount: 50, row: expired, session })).toBe(0);
    expect(await coins()).toMatchObject({ balance: 0 });
    expect((await coinRows()).map(({ amount, balance_after }) => [amount, balance_after])).toEqual([[30, 30], [10, 20], [20, 0]]);
  });
});

describe('the door', () => {
  it('is the only place that moves a balance or writes its row', () => {
    const root = path.join(__dirname, '../../../../..');
    const writes = /(WalletTransactionModel|CoinTransactionModel)\s*\.(create|insertMany|insertOne|bulkWrite)\b|(WalletModel|CoinBalanceModel)\s*\.(create|insertMany|updateOne|updateMany|bulkWrite|findOneAndReplace)\b|\$inc: \{ balance/;
    const elsewhere = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.includes('__tests__') && !file.endsWith('moneyLedger.ts'))
      .filter((file) => writes.test(readFileSync(path.join(root, file), 'utf8')));
    expect(elsewhere).toEqual([]);
  });
});
