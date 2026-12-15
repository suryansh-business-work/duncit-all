import { Types } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { BankCheckAttemptModel, type IBankCheckAttempt } from '@modules/access/verification/bankCheckAttempt.model';
import { UserModel } from '@modules/access/user/user.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { attemptStatus } from './bankCheck.service';

/**
 * The Finance console's list of every ₹1 bank check, and one check's details.
 * Only the last four characters of a destination are ever stored or shown.
 */

const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['account_holder_name', 'registered_name', 'record_label', 'destination_last4', 'razorpay_validation_id'],
  sortFields: { created_at: 'created_at', completed_at: 'completed_at', record_label: 'record_label', source: 'source' },
  filterFields: {
    source: { type: 'enum' },
    state: { type: 'enum' },
    verdict: { type: 'enum' },
    payout_method: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

interface Person {
  name: string;
  email: string;
}

interface PersonDoc {
  _id: Types.ObjectId;
  profile?: { first_name?: string; last_name?: string };
  auth?: { email?: string };
}

async function peopleById(ids: (Types.ObjectId | null | undefined)[]): Promise<Map<string, Person>> {
  const wanted = ids.filter((id): id is Types.ObjectId => !!id);
  if (wanted.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: wanted } })
    .select('profile.first_name profile.last_name auth.email')
    .lean<PersonDoc[]>();
  return new Map(
    users.map((u) => [
      String(u._id),
      {
        name: [u.profile?.first_name, u.profile?.last_name].filter(Boolean).join(' ').trim(),
        email: u.auth?.email ?? '',
      },
    ])
  );
}

function toRow(a: IBankCheckAttempt, people: Map<string, Person>) {
  const owner = people.get(String(a.user_id));
  return {
    id: String(a._id),
    source: a.source ?? 'USER',
    record_id: a.record_id ? String(a.record_id) : null,
    record_label: a.record_label || owner?.name || '',
    user_id: String(a.user_id),
    user_name: owner?.name ?? '',
    user_email: owner?.email ?? '',
    account_holder_name: a.account_holder_name ?? '',
    registered_name: a.registered_name ?? '',
    payout_method: a.payout_method,
    destination_last4: a.destination_last4 ?? '',
    ifsc_code: a.ifsc_code ?? '',
    status: attemptStatus(a),
    failure_reason: a.failure_reason ?? '',
    created_at: a.created_at.toISOString(),
    completed_at: a.completed_at?.toISOString() ?? null,
  };
}

export async function bankChecksTable(input?: TableQueryInput | null) {
  const { docs, total, page, page_size } = await runTableQuery<IBankCheckAttempt>(BankCheckAttemptModel, {}, input, TABLE_CONFIG);
  const people = await peopleById(docs.map((d) => d.user_id));
  return { rows: docs.map((d) => toRow(d, people)), total, page, page_size };
}

export async function bankCheckDetail(id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  const attempt = await BankCheckAttemptModel.findById(id).lean<IBankCheckAttempt>();
  if (!attempt) return null;
  const [people, verification] = await Promise.all([
    peopleById([attempt.user_id, attempt.initiated_by]),
    (attempt.source ?? 'USER') === 'USER'
      ? UserVerificationModel.findOne({ user_id: attempt.user_id, type: 'BANK_ACCOUNT' }).select('status').lean()
      : null,
  ]);
  const actor = attempt.initiated_by ? people.get(String(attempt.initiated_by)) : undefined;
  return {
    ...toRow(attempt, people),
    account_status: attempt.account_status ?? '',
    razorpay_contact_id: attempt.razorpay_contact_id ?? '',
    razorpay_fund_account_id: attempt.razorpay_fund_account_id ?? '',
    razorpay_validation_id: attempt.razorpay_validation_id ?? '',
    initiated_by_name: actor?.name || actor?.email || '',
    verification_status: verification?.status ?? null,
  };
}
