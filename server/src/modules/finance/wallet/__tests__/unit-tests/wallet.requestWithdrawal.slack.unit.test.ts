/**
 * walletService.requestWithdrawal → Finance Slack alert. What matters: once the
 * debit + withdrawal record are committed, Finance is told about exactly that
 * saved record; a request refused before anything is written (bad amount, no
 * account, below the floor, lost balance race) announces nothing.
 */
const announceWithdrawalRequested = jest.fn();
const walletFindOneAndUpdate = jest.fn();
const withdrawalCreate = jest.fn();
const txnCreate = jest.fn();

jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceWithdrawalRequested: (row: unknown) => announceWithdrawalRequested(row),
}));
jest.mock('../../wallet.model', () => ({
  WITHDRAWER_ROLE_BY_KIND: {},
  WalletModel: { findOneAndUpdate: (...a: unknown[]) => walletFindOneAndUpdate(...a) },
  WalletTransactionModel: {
    find: () => ({ sort: () => ({ lean: async () => [] }) }),
    create: (...a: unknown[]) => txnCreate(...a),
  },
  WalletWithdrawalModel: {
    find: () => ({ select: () => ({ lean: async () => [] }) }),
    create: (...a: unknown[]) => withdrawalCreate(...a),
  },
}));
jest.mock('@modules/finance/finance/finance.model', () => ({
  MIN_WITHDRAWAL_FIELD: { HOST: 'host', VENUE_OWNER: 'venue_owner', ECOMM_MANAGER: 'ecomm_manager', CLUB_ADMIN: 'club_admin' },
  getFinanceSettings: async () => ({ currency_symbol: '₹', host_payout_mode: 'IMMEDIATE', payout_day_of_week: 1, payout_time: '10:00' }),
  getMinWithdrawals: async () => ({ host: 100, venue_owner: 100, ecomm_manager: 100, club_admin: 100 }),
  setMinWithdrawals: jest.fn(),
}));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: {
    findById: () => ({
      select: async () => ({ auth: { email: 'host@x.com' }, profile: { first_name: 'Asha', last_name: 'K' }, metadata: { role_keys: ['HOST'] } }),
    }),
  },
}));
jest.mock('@utils/table-query', () => ({ runTableQuery: jest.fn() }));
jest.mock('@utils/mongoTransaction', () => ({
  ...jest.requireActual<object>('@utils/mongoTransaction'),
  withTransaction: (fn: (s: undefined) => unknown) => fn(undefined),
}));
jest.mock('@modules/finance/payout/withdrawal.state', () => ({ withdrawalStatePub: () => ({}) }));
const withdrawalAccount = jest.fn();
jest.mock('../../withdrawal.account', () => ({ withdrawalAccount: (...a: unknown[]) => withdrawalAccount(...a) }));
// What the wallet screens read back is not part of requesting a withdrawal.
jest.mock('../../walletEntries.service', () => ({ ledgerEntryDetails: jest.fn() }));
jest.mock('../../walletStatement.service', () => ({ maskAccountNumber: () => '', maskUpiId: () => '' }));

import { walletService } from '../../wallet.service';

const USER = '64b7f0c2a1b2c3d4e5f6a7b8';

beforeEach(() => {
  jest.clearAllMocks();
  walletFindOneAndUpdate.mockResolvedValue({ balance: 1000 });
  withdrawalCreate.mockImplementation(async ([row]: [Record<string, unknown>]) => [{ _id: 'w1', status: 'PENDING', ...row }]);
  txnCreate.mockResolvedValue([]);
  withdrawalAccount.mockResolvedValue({
    account: { payout_method: 'UPI', account_holder_name: 'Asha K', account_number: '', ifsc_code: '', upi_id: 'asha@upi' },
    method: 'UPI',
  });
});

describe('walletService.requestWithdrawal Slack alert', () => {
  it('announces the saved withdrawal record', async () => {
    const pub = await walletService.requestWithdrawal(USER, { amount: 250, payout_method: 'UPI', upi_id: 'asha@upi' });
    expect(announceWithdrawalRequested).toHaveBeenCalledTimes(1);
    const row = announceWithdrawalRequested.mock.calls[0][0];
    expect(row).toEqual(
      expect.objectContaining({
        _id: 'w1',
        withdrawal_id: pub.withdrawal_id,
        amount: 250,
        beneficiary_name: 'Asha K',
        beneficiary_email: 'host@x.com',
        withdrawer_role: 'HOST',
        payout_method: 'UPI',
      })
    );
    expect(withdrawalCreate).toHaveBeenCalledTimes(1);
  });

  it('announces nothing when the request is refused before saving', async () => {
    await expect(walletService.requestWithdrawal(USER, { amount: 0, upi_id: 'x' })).rejects.toThrow('greater than 0');
    await expect(walletService.requestWithdrawal(USER, { amount: 50, upi_id: 'x' })).rejects.toThrow('minimum withdrawal');
    // An unverified account is refused before the wallet is even read.
    const walletReads = walletFindOneAndUpdate.mock.calls.length;
    withdrawalAccount.mockRejectedValueOnce(new Error('Verify this account with the ₹1 bank check before withdrawing to it.'));
    await expect(walletService.requestWithdrawal(USER, { amount: 250, upi_id: 'x' })).rejects.toThrow('₹1 bank check');
    expect(walletFindOneAndUpdate).toHaveBeenCalledTimes(walletReads);
    expect(announceWithdrawalRequested).not.toHaveBeenCalled();
  });

  it('announces nothing when the balance race is lost at the debit', async () => {
    walletFindOneAndUpdate.mockResolvedValueOnce({ balance: 1000 }).mockResolvedValueOnce(null);
    await expect(walletService.requestWithdrawal(USER, { amount: 250, upi_id: 'x' })).rejects.toThrow('Insufficient wallet balance');
    expect(withdrawalCreate).not.toHaveBeenCalled();
    expect(announceWithdrawalRequested).not.toHaveBeenCalled();
  });
});
