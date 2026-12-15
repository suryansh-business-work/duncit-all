import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { getFinanceSettings, WITHDRAWER_ROLES } from '@modules/finance/finance/finance.model';
import { payoutSetupGaps } from '@modules/finance/payout/razorpayX.gateway';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WalletModel } from './wallet.model';
import { payoutCycleOf, resolveWithdrawerRole } from './wallet.service';
import { payoutChoiceOf, PAYOUT_CYCLE_MODES } from './payoutCycle.service';
import { maskAccountNumber, maskUpiId } from './walletStatement.service';

/**
 * Finance › User Payout Cycles: everyone who can be paid out, with the cycle
 * their requests follow, their wallet balance and where their own ₹1 bank check
 * stands. One query per collection for the whole page, never one per row.
 */

const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['auth.email', 'profile.first_name', 'profile.last_name', 'auth.phone.number'],
  sortFields: {
    name: 'profile.first_name',
    payout_mode_choice: 'finance.payout_mode',
    created_at: 'metadata.created_at',
  },
  filterFields: {
    payout_mode_choice: { path: 'finance.payout_mode', type: 'enum' },
  },
  defaultSort: { 'profile.first_name': 1 },
};

interface PayeeDoc {
  _id: Types.ObjectId;
  auth?: { email?: string; phone?: { extension?: string; number?: string } };
  profile?: { first_name?: string; last_name?: string };
  metadata?: { role_keys?: string[] };
  /** Hydrated, so the schema defaults are always there (payout_mode_reason is '' when never set). */
  finance: { payout_mode?: unknown; payout_mode_reason: string };
}

interface BankRow {
  user_id: Types.ObjectId;
  status?: string;
  bank?: { payout_method?: string; account_number?: string; ifsc_code?: string; upi_id?: string } | null;
}

/** The destination of a person's own bank verification, masked. Pure. */
export function maskedBank(bank: BankRow['bank']): string {
  if (!bank?.payout_method) return '';
  if (bank.payout_method === 'UPI') return maskUpiId(bank.upi_id);
  return bank.account_number ? `${maskAccountNumber(bank.account_number)} · ${bank.ifsc_code ?? ''}` : '';
}

/** People who can be paid: a payout role, a cycle of their own, or money in their wallet. */
async function payeeFilter() {
  const funded = await WalletModel.find({ balance: { $gt: 0 } }).select('user_id').lean();
  return {
    $or: [
      { 'metadata.role_keys': { $in: WITHDRAWER_ROLES } },
      { 'finance.payout_mode': { $in: PAYOUT_CYCLE_MODES } },
      { _id: { $in: funded.map((w) => w.user_id) } },
    ],
  };
}

export async function userPayoutCyclesTable(input?: TableQueryInput | null) {
  const [settings, setupMissing, filter] = await Promise.all([getFinanceSettings(), payoutSetupGaps(), payeeFilter()]);
  const { docs, total, page, page_size } = await runTableQuery<PayeeDoc>(UserModel, filter, input, TABLE_CONFIG, {
    projection: { auth: 1, profile: 1, 'metadata.role_keys': 1, finance: 1 },
  });
  const ids = docs.map((d) => d._id);
  const [wallets, banks] = await Promise.all([
    WalletModel.find({ user_id: { $in: ids } }).select('user_id balance').lean(),
    UserVerificationModel.find({ user_id: { $in: ids }, type: 'BANK_ACCOUNT' }).select('user_id status bank').lean<BankRow[]>(),
  ]);
  const balanceOf = new Map(wallets.map((w) => [String(w.user_id), w.balance]));
  const bankOf = new Map(banks.map((b) => [String(b.user_id), b]));
  const rows = docs.map((doc) => {
    const id = String(doc._id);
    const role = resolveWithdrawerRole(doc.metadata?.role_keys ?? []);
    const cycle = payoutCycleOf(settings, { role, choice: payoutChoiceOf(doc) });
    const bank = bankOf.get(id);
    return {
      user_id: id,
      name: [doc.profile?.first_name, doc.profile?.last_name].filter(Boolean).join(' ').trim() || doc.auth?.email || 'Unnamed',
      email: doc.auth?.email ?? '',
      phone: doc.auth?.phone?.number ? `${doc.auth.phone.extension ?? ''}${doc.auth.phone.number}` : '',
      withdrawer_role: role,
      ...cycle,
      next_payout_at: cycle.next_payout_at.toISOString(),
      payout_mode_reason: doc.finance.payout_mode_reason,
      balance: balanceOf.get(id) ?? 0,
      bank_verification: bank?.status ?? 'NOT_STARTED',
      bank_destination: maskedBank(bank?.bank),
    };
  });
  return { rows, total, page, page_size, currency_symbol: settings.currency_symbol, setup_missing: setupMissing };
}
