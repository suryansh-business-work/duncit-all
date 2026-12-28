import crypto from 'node:crypto';
import { GraphQLError } from 'graphql';
import { Types, type ClientSession } from 'mongoose';
import {
  WalletModel,
  WalletTransactionModel,
  WalletWithdrawalModel,
  WITHDRAWER_ROLE_BY_KIND,
  type IWallet,
  type IWalletTransaction,
  type IWalletWithdrawal,
} from './wallet.model';
import { defaultPayoutMode, payoutChoiceOf, writePayoutCycle, type PayoutCycleMode } from './payoutCycle.service';
import { withdrawalAccount } from './withdrawal.account';
import { announceWithdrawalRequested } from '@modules/finance/finance/finance.slack';
import {
  getFinanceSettings,
  getMinWithdrawals,
  setMinWithdrawals,
  MIN_WITHDRAWAL_FIELD,
  type IFinanceSettings,
  type IMinWithdrawal,
  type WithdrawerRole,
} from '@modules/finance/finance/finance.model';
import { UserModel } from '@modules/access/user/user.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { withTransaction } from '@utils/mongoTransaction';
import { allocateWithdrawal, consumedByRelease, type PodCredit } from './withdrawal-allocation';
import { withdrawalStatePub } from '@modules/finance/payout/withdrawal.state';

const withdrawalId = () => `wd_${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;

/**
 * The pod earnings this user has not withdrawn yet, oldest first, ready for
 * {@link allocateWithdrawal}.
 *
 * The pod link lives on the CREDIT side of the ledger: every POD_COMPLETION
 * credit carries the pod and the release that paid it. The release is then read
 * for the leg it was earned through (host / venue / club admin / seller), which
 * is the role the Finance pod view reports.
 *
 * Credits whose release no longer resolves are still returned — losing the
 * title is better than dropping the money out of the attribution entirely.
 */
async function podCreditsFor(userId: string): Promise<PodCredit[]> {
  const credits = await WalletTransactionModel.find({
    user_id: new Types.ObjectId(userId),
    type: 'CREDIT',
    source: 'POD_COMPLETION',
    pod_id: { $ne: null },
  })
    .sort({ created_at: 1 })
    .lean();
  if (credits.length === 0) return [];

  const releaseIds = credits.map((c: any) => c.release_id).filter(Boolean);
  const { PaymentReleaseModel } = await import('@modules/finance/finance/paymentRelease.model');
  const releases = releaseIds.length
    ? await PaymentReleaseModel.find({ release_id: { $in: releaseIds } })
        .select('release_id kind pod_title')
        .lean()
    : [];
  const releaseById = new Map(releases.map((r: any) => [String(r.release_id), r]));

  return credits.map((c: any) => {
    const release = releaseById.get(String(c.release_id ?? ''));
    return {
      pod_id: String(c.pod_id),
      pod_title: release?.pod_title ?? '',
      release_id: String(c.release_id ?? ''),
      // A credit with no resolvable release still belongs to its pod; HOST is
      // the same default the withdrawer_role precedence falls back to.
      kind: release?.kind ?? 'HOST_PAYMENT',
      amount: Number(c.amount) || 0,
    };
  });
}

/**
 * Attribution for one new withdrawal of `amount`.
 *
 * REJECTED withdrawals are left out of the consumed tally on purpose: a
 * rejection hands the money back to the wallet, so the releases behind it are
 * available to be drawn again.
 *
 * Not serialised against a concurrent request from the SAME user: two of them
 * could read this tally before either has written, and attribute one release
 * twice. That is deliberate — the money is already safe, because the balance
 * debit above is a single atomic findOneAndUpdate that no pair of requests can
 * both win. What can drift is the reporting, which is why the Finance view
 * calls this an attributed total rather than an amount owed. Taking a lock here
 * would put a wallet write behind a second round-trip to protect a label.
 */
async function allocationsFor(userId: string, amount: number) {
  const [credits, existing] = await Promise.all([
    podCreditsFor(userId),
    WalletWithdrawalModel.find({
      user_id: new Types.ObjectId(userId),
      status: { $in: ['PENDING', 'PAID'] },
    })
      .select('allocations')
      .lean(),
  ]);
  return allocateWithdrawal(credits, consumedByRelease(existing as any), amount);
}
const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const clean = (value: string | number | null | undefined, max = 160) => String(value ?? '').trim().slice(0, max);

/**
 * Withdrawer-role precedence, most specific capacity first.
 *
 * A user can hold several of these at once — a venue owner who also runs pods
 * holds HOST too — but there is ONE wallet and one balance, so exactly one
 * minimum has to apply. The order is FIXED and never derived from the
 * configured amounts: the role is stamped on the payout record permanently, so
 * picking "whichever role has the cheapest floor today" would make the stamped
 * role change meaning the moment Finance edits a setting. HOST comes last
 * because almost every earning user also holds it, so leading with it would
 * collapse every partner into the host floor.
 */
const WITHDRAWER_ROLE_PRECEDENCE: WithdrawerRole[] = ['VENUE_OWNER', 'CLUB_ADMIN', 'ECOMM_MANAGER', 'HOST'];

/** Ticket wording for the four capacities — used in the eligibility errors. */
const WITHDRAWER_ROLE_LABEL: Record<WithdrawerRole, string> = {
  HOST: 'Host',
  VENUE_OWNER: 'Venue Owner',
  ECOMM_MANAGER: 'E-Commerce Brand',
  CLUB_ADMIN: 'Club Admin',
};

/** First precedence match, HOST when the user holds none of the four. */
export function resolveWithdrawerRole(roleKeys: readonly string[]): WithdrawerRole {
  const held = new Set(roleKeys);
  return WITHDRAWER_ROLE_PRECEDENCE.find((role) => held.has(role)) ?? 'HOST';
}

interface PayoutProfile {
  role: WithdrawerRole;
  choice: PayoutCycleMode | null;
}

/** The capacity a person withdraws in and their own payout cycle. */
async function payoutProfileOf(userId: string): Promise<PayoutProfile> {
  const user = await UserModel.findById(userId)
    .select('metadata.role_keys finance.payout_mode')
    .lean<{ metadata?: { role_keys?: string[] }; finance?: { payout_mode?: unknown } }>();
  return { role: resolveWithdrawerRole(user?.metadata?.role_keys ?? []), choice: payoutChoiceOf(user) };
}

/** The cycle a person's requests follow (their own, else Duncit's for their role) and when it next pays. */
export function payoutCycleOf(fs: IFinanceSettings, profile: PayoutProfile, now = new Date()) {
  const fallback = defaultPayoutMode(fs, profile.role);
  const mode = profile.choice ?? fallback;
  return {
    payout_mode: mode,
    payout_mode_choice: profile.choice,
    default_payout_mode: fallback,
    next_payout_at: nextPayoutDate(mode, fs.payout_day_of_week, fs.payout_time, now),
  };
}

const minimumFor = (minimums: IMinWithdrawal, role: WithdrawerRole) =>
  round2(minimums[MIN_WITHDRAWAL_FIELD[role]]);

/** Next disbursement date for a payout mode, from the configured cycle. */
export function nextPayoutDate(mode: string, dayOfWeek: number, time: string, now = new Date()): Date {
  const [h, m] = (time || '18:00').split(':').map((x) => Number(x) || 0);
  if (mode === 'WEEKLY') {
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    let diff = (dayOfWeek - d.getDay() + 7) % 7;
    if (diff === 0 && d <= now) diff = 7;
    d.setDate(d.getDate() + diff);
    return d;
  }
  if (mode === 'MONTH_END') {
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, h, m, 0, 0);
    return end <= now ? new Date(now.getFullYear(), now.getMonth() + 2, 0, h, m, 0, 0) : end;
  }
  return now; // IMMEDIATE
}

function walletPub(doc: IWallet, fs: IFinanceSettings, profile: PayoutProfile, minimum: number) {
  const balance = round2(doc.balance);
  const cycle = payoutCycleOf(fs, profile);
  return {
    balance,
    currency_symbol: doc.currency_symbol,
    ...cycle,
    next_payout_at: cycle.next_payout_at.toISOString(),
    withdrawer_role: profile.role,
    min_withdrawal_amount: minimum,
    // The eligibility answer itself, so mWeb and native disable the Withdraw
    // button on exactly the rule requestWithdrawal enforces instead of each
    // re-implementing the comparison.
    can_withdraw: balance >= minimum,
  };
}

const txnPub = (t: IWalletTransaction) => ({
  id: String(t._id),
  type: t.type,
  amount: t.amount,
  balance_after: t.balance_after,
  source: t.source,
  reason: t.reason ?? '',
  pod_id: t.pod_id ? String(t.pod_id) : null,
  created_at: t.created_at?.toISOString?.() ?? '',
});

export const withdrawalPub = (w: IWalletWithdrawal) => ({
  id: String(w._id),
  withdrawal_id: w.withdrawal_id,
  user_id: String(w.user_id),
  beneficiary_name: w.beneficiary_name ?? '',
  beneficiary_email: w.beneficiary_email ?? '',
  amount: w.amount,
  withdrawer_role: w.withdrawer_role ?? 'HOST',
  status: w.status,
  payout_method: w.payout_method,
  account_holder_name: w.account_holder_name ?? '',
  account_number: w.account_number ?? '',
  ifsc_code: w.ifsc_code ?? '',
  upi_id: w.upi_id ?? '',
  scheduled_for: w.scheduled_for?.toISOString?.() ?? '',
  reject_reason: w.reject_reason ?? '',
  requested_at: w.requested_at?.toISOString?.() ?? '',
  allocations: (w.allocations ?? []).map((a) => ({
    pod_id: String(a.pod_id),
    pod_title: a.pod_title ?? '',
    release_id: a.release_id ?? '',
    kind: a.kind,
    role: WITHDRAWER_ROLE_BY_KIND[a.kind] ?? 'HOST',
    amount: a.amount,
  })),
  reviewed_at: w.reviewed_at?.toISOString?.() ?? null,
  paid_at: w.paid_at?.toISOString?.() ?? null,
  created_at: w.created_at?.toISOString?.() ?? '',
  ...withdrawalStatePub(w),
});

/** Allowlists for the shared table engine (withdrawalRequestsTable — DUNCIT TABLE CONTRACT v1). */
const WITHDRAWAL_TABLE_CONFIG: TableEntityConfig = {
  // The RazorpayX payout id and the bank's UTR find a withdrawal too — the ids
  // the Razorpay dashboard and the payee's bank statement show.
  searchFields: [
    'withdrawal_id',
    'beneficiary_name',
    'beneficiary_email',
    'upi_id',
    'account_number',
    'payout.razorpay_payout_id',
    'payout.utr',
  ],
  sortFields: {
    beneficiary_name: 'beneficiary_name',
    amount: 'amount',
    status: 'status',
    approval_status: 'approval_status',
    payout_status: 'payout.status',
    requested_amount: 'requested_amount',
    payout_method: 'payout_method',
    withdrawer_role: 'withdrawer_role',
    scheduled_for: 'scheduled_for',
    requested_at: 'requested_at',
    created_at: 'created_at',
  },
  filterFields: {
    status: { type: 'enum' },
    approval_status: { type: 'enum' },
    payout_status: { type: 'enum', path: 'payout.status' },
    payout_method: { type: 'enum' },
    withdrawer_role: { type: 'enum' },
    beneficiary_name: { type: 'string' },
    amount: { type: 'number' },
    scheduled_for: { type: 'date' },
    requested_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/**
 * The role-wise minimum-withdrawal gate. WHAT IS COMPARED, spelled out because
 * getting it wrong is the whole feature:
 *
 *  1. BALANCE >= minimum — the ticket's rule verbatim: a withdrawer may only
 *     initiate a withdrawal once their TOTAL WITHDRAWABLE AMOUNT has reached
 *     the floor configured for their role. This is the number
 *     `myWallet.can_withdraw` reports, so the apps gate on exactly this.
 *  2. AMOUNT >= minimum — a floor that only checked the balance would let
 *     someone sitting on ₹5,000 raise twenty ₹250 payouts, i.e. twenty bank
 *     transfers below the floor the setting exists to prevent. A "Minimum
 *     Withdrawal Amount" is a floor on the payout, not merely on the balance.
 *
 * The minimum is read at REQUEST time and never re-read afterwards: changing a
 * minimum must not re-gate or invalidate an already-submitted request, which
 * keeps the amount and role it was created with.
 */
function assertWithdrawalEligible(args: {
  balance: number;
  amount: number;
  minimum: number;
  role: WithdrawerRole;
  currency: string;
}) {
  const { balance, amount, minimum, role, currency } = args;
  if (minimum <= 0) return;
  const floor = `${currency}${minimum}`;
  if (balance < minimum) {
    throw new GraphQLError(
      `A ${WITHDRAWER_ROLE_LABEL[role]} can withdraw once the wallet balance reaches ${floor}. Available: ${currency}${balance}.`,
      { extensions: { code: 'BAD_USER_INPUT' } }
    );
  }
  if (amount < minimum) {
    throw new GraphQLError(`The minimum withdrawal for a ${WITHDRAWER_ROLE_LABEL[role]} is ${floor}.`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

async function ensureWallet(userId: string, currency: string) {
  return WalletModel.findOneAndUpdate(
    { user_id: new Types.ObjectId(userId) },
    { $setOnInsert: { balance: 0, currency_symbol: currency } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

/**
 * Atomic, overdraw-safe debit. The floor rides in the filter as well as in the
 * eligibility guard so two concurrent requests cannot both pass the read and
 * leave the balance under the minimum.
 */
async function debitWallet(userId: string, amount: number, minimum: number, session: ClientSession | undefined) {
  const wallet = await WalletModel.findOneAndUpdate(
    { user_id: new Types.ObjectId(userId), balance: { $gte: Math.max(amount, minimum) } },
    { $inc: { balance: -amount } },
    { new: true, session }
  );
  if (!wallet) {
    throw new GraphQLError('Insufficient wallet balance', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return wallet;
}

/**
 * Hands money from a withdrawal back to the wallet, with its ledger row: all of
 * it for a rejection, or only the part not approved for a partial approval
 * (`amount`, with its own `label`).
 */
export async function refundWithdrawal(
  doc: IWalletWithdrawal,
  reason: string,
  session: ClientSession | undefined,
  opts: { amount?: number; label?: string } = {}
) {
  const refund = round2(opts.amount ?? doc.amount);
  const wallet = await WalletModel.findOneAndUpdate(
    { user_id: doc.user_id },
    { $inc: { balance: refund } },
    { new: true, upsert: true, setDefaultsOnInsert: true, session }
  );
  await WalletTransactionModel.create(
    [
      {
        user_id: doc.user_id,
        type: 'CREDIT',
        amount: refund,
        balance_after: round2(wallet!.balance),
        source: 'WITHDRAWAL_REVERSAL',
        // Clamped to the transaction's own 300-char `reason` limit: a 500-char
        // reject reason made this insert fail validation AFTER the wallet had
        // already been credited, leaving the row PENDING with the money back —
        // and every retry credited it again.
        reason: clean(`${opts.label ?? 'Withdrawal rejected'}: ${reason}`, 300),
        withdrawal_id: doc.withdrawal_id,
      },
    ],
    { session }
  );
}

export const walletService = {
  /** Credit a host's wallet for an approved pod-completion payout. Idempotent
   * per release_id so a re-review never double-credits. Given a `session`, it
   * joins the caller's transaction, so the credit stands or falls with the
   * approval that ordered it. */
  async creditPodPayout(
    userId: string,
    amount: number,
    opts: { pod_id?: any; release_id?: string; reason?: string; session?: ClientSession }
  ) {
    const value = round2(amount);
    if (!Types.ObjectId.isValid(userId) || value <= 0) return;
    const fs = await getFinanceSettings();
    // Balance and ledger row commit together: a crash between them would leave
    // money in the wallet with no CREDIT behind it, and the release_id check
    // would then let a retry credit it a second time. The check sits inside so
    // two concurrent credits conflict on the wallet and the retry sees the row.
    await withTransaction(async (session) => {
      if (opts.release_id) {
        const exists = await WalletTransactionModel.exists({ release_id: opts.release_id, type: 'CREDIT' }).session(
          session ?? null
        );
        if (exists) return;
      }
      const wallet = await WalletModel.findOneAndUpdate(
        { user_id: new Types.ObjectId(userId) },
        { $inc: { balance: value }, $setOnInsert: { currency_symbol: fs.currency_symbol } },
        { upsert: true, new: true, setDefaultsOnInsert: true, session }
      );
      await WalletTransactionModel.create(
        [
          {
            user_id: new Types.ObjectId(userId),
            type: 'CREDIT',
            amount: value,
            balance_after: round2(wallet!.balance),
            source: 'POD_COMPLETION',
            reason: opts.reason ?? 'Pod completion payout',
            pod_id: opts.pod_id ?? null,
            release_id: opts.release_id ?? null,
          },
        ],
        { session }
      );
    }, opts.session);
  },

  async getMyWallet(userId: string) {
    const fs = await getFinanceSettings();
    const [wallet, minimums, profile] = await Promise.all([
      ensureWallet(userId, fs.currency_symbol),
      getMinWithdrawals(),
      payoutProfileOf(userId),
    ]);
    return walletPub(wallet, fs, profile, minimumFor(minimums, profile.role));
  },

  /** The person picks their own payout cycle (null = Duncit's default) and gets their wallet back. */
  async setMyPayoutCycle(userId: string, mode: unknown) {
    await writePayoutCycle(userId, mode);
    return walletService.getMyWallet(userId);
  },

  /** Role-wise minimum withdrawal amounts (Finance → Withdrawal Settings). */
  async getWithdrawalMinimums() {
    return getMinWithdrawals();
  },

  /** Patch one or more role minimums; roles left out keep their stored value. */
  async updateWithdrawalMinimums(input: Partial<IMinWithdrawal>) {
    const patch: Partial<IMinWithdrawal> = {};
    for (const field of Object.values(MIN_WITHDRAWAL_FIELD)) {
      const value = input?.[field];
      if (value === undefined || value === null) continue;
      if (!Number.isFinite(value) || value < 0) {
        throw new GraphQLError(`${field} minimum must be 0 or more`, { extensions: { code: 'BAD_USER_INPUT' } });
      }
      patch[field] = round2(value);
    }
    return setMinWithdrawals(patch);
  },

  async listTransactions(userId: string) {
    const docs = await WalletTransactionModel.find({ user_id: new Types.ObjectId(userId) })
      .sort({ created_at: -1 })
      .limit(200);
    return docs.map(txnPub);
  },

  async listMyWithdrawals(userId: string) {
    const docs = await WalletWithdrawalModel.find({ user_id: new Types.ObjectId(userId) })
      .sort({ created_at: -1 })
      .limit(100);
    return docs.map(withdrawalPub);
  },

  async requestWithdrawal(userId: string, input: any) {
    const amount = round2(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new GraphQLError('Withdrawal amount must be greater than 0', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    // Money goes only to an account Duncit verified; its details come from the
    // record, never from what the request typed.
    const { account, method } = await withdrawalAccount(userId, input);
    const fs = await getFinanceSettings();
    const user: any = await UserModel.findById(userId).select(
      'auth.email profile.first_name profile.last_name metadata.role_keys finance.payout_mode'
    );
    const [minimums, current] = await Promise.all([
      getMinWithdrawals(),
      ensureWallet(userId, fs.currency_symbol),
    ]);
    const role = resolveWithdrawerRole(user?.metadata?.role_keys ?? []);
    const minimum = minimumFor(minimums, role);
    assertWithdrawalEligible({
      balance: round2(current.balance),
      amount,
      minimum,
      role,
      currency: fs.currency_symbol,
    });
    const name = [user?.profile?.first_name, user?.profile?.last_name].filter(Boolean).join(' ').trim();
    // The debit, the withdrawal record and its DEBIT ledger row are one unit: a
    // failure after the debit must not leave the balance reduced with no
    // withdrawal for Finance to pay or reject.
    const doc = await withTransaction(async (session) => {
      const wallet = await debitWallet(userId, amount, minimum, session);
      // Which pods this money came from, decided here and frozen on the record.
      // Read AFTER the debit succeeded so a request that lost the balance race
      // never consumes credits, and never re-derived afterwards.
      const allocations = await allocationsFor(userId, amount);
      const [created] = await WalletWithdrawalModel.create(
        [
          {
            withdrawal_id: withdrawalId(),
            user_id: new Types.ObjectId(userId),
            allocations,
            beneficiary_name: name || user?.auth?.email || 'Host',
            beneficiary_email: user?.auth?.email ?? '',
            amount,
            withdrawer_role: role,
            payout_method: method,
            account_holder_name: clean(account.account_holder_name),
            account_number: method === 'UPI' ? '' : clean(account.account_number, 40),
            ifsc_code: method === 'UPI' ? '' : clean(account.ifsc_code, 20),
            upi_id: method === 'UPI' ? clean(account.upi_id, 120) : '',
            scheduled_for: payoutCycleOf(fs, { role, choice: payoutChoiceOf(user) }).next_payout_at,
          },
        ],
        { session }
      );
      await WalletTransactionModel.create(
        [
          {
            user_id: new Types.ObjectId(userId),
            type: 'DEBIT',
            amount,
            balance_after: round2(wallet.balance),
            source: 'WITHDRAWAL',
            reason: 'Withdrawal requested',
            withdrawal_id: created.withdrawal_id,
          },
        ],
        { session }
      );
      return created;
    });
    announceWithdrawalRequested(doc);
    return withdrawalPub(doc);
  },

  async listAllWithdrawals(status?: string | null) {
    const query: any = {};
    if (status) query.status = status;
    const docs = await WalletWithdrawalModel.find(query).sort({ created_at: -1 }).limit(300);
    return docs.map(withdrawalPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the withdrawalRequestsTable query. */
  async withdrawalsTable(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IWalletWithdrawal>(
      WalletWithdrawalModel,
      {},
      input,
      WITHDRAWAL_TABLE_CONFIG
    );
    return { rows: docs.map(withdrawalPub), total, page, page_size };
  },

  /** Finance → Withdrawal Payments, level 1: one row per pod withdrawn against. */
  async podWithdrawalGroupsTable(input?: TableQueryInput | null) {
    const { withdrawalPodsService } = await import('./withdrawalPods.service');
    return withdrawalPodsService.podWithdrawalGroupsTable(input);
  },

  /** The drill-down header: one pod's row, or null when nothing was withdrawn. */
  async podWithdrawalSummary(podId: string) {
    const { withdrawalPodsService } = await import('./withdrawalPods.service');
    return withdrawalPodsService.podWithdrawalSummary(podId);
  },

  /** Finance → Withdrawal Payments, level 2: one pod's withdrawal requests. */
  async podWithdrawalsTable(podId: string, input?: TableQueryInput | null) {
    const { withdrawalPodsService } = await import('./withdrawalPods.service');
    return withdrawalPodsService.podWithdrawalsTable(podId, input, WITHDRAWAL_TABLE_CONFIG, withdrawalPub);
  },

  async reviewWithdrawal(id: string, status: string, reason: string | undefined, reviewerId?: string | null) {
    if (!['PAID', 'REJECTED'].includes(status)) {
      throw new GraphQLError('Select PAID or REJECTED', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const cleaned = clean(reason, 500);
    if (status === 'REJECTED' && !cleaned) {
      throw new GraphQLError('A reason is required to reject', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    // Read, refund and status flip in one transaction: two reviewers rejecting
    // the same row at once conflict on it, and the retry sees it is no longer
    // PENDING instead of refunding a second time.
    const doc = await withTransaction(async (session) => {
      const row = await WalletWithdrawalModel.findById(id).session(session ?? null);
      if (!row) throw new GraphQLError('Withdrawal not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'PENDING') {
        throw new GraphQLError('Only pending withdrawals can be reviewed', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      if (status === 'REJECTED') {
        await refundWithdrawal(row, cleaned, session);
        row.reject_reason = cleaned;
        // The money is back in the wallet, so the pod earnings behind it are
        // spendable again. Clearing the attribution is what makes the NEXT
        // withdrawal able to draw those same releases — and it drops the
        // rejected row out of the Finance pod view, where it would otherwise
        // read as a live claim on a pod that was never paid.
        row.set('allocations', []);
      }
      row.status = status as IWalletWithdrawal['status'];
      row.reviewed_by = reviewerId ? new Types.ObjectId(reviewerId) : null;
      row.reviewed_at = new Date();
      if (status === 'PAID') row.paid_at = new Date();
      await row.save({ session });
      return row;
    });
    return withdrawalPub(doc);
  },
};
