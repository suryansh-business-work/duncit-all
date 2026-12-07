import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  VENDOR_BILLED_ACTIONS,
  VerificationLogModel,
  type VerificationLogAction,
  type VerificationLogOutcome,
  type VerificationLogType,
  type VerificationLogVendor,
} from './verificationLog.model';

/**
 * Writing and reading the verification trail. A trail that fails to write must
 * never undo a check that already happened (or cost money), so {@link logVerification}
 * reports the failure to the server log instead of throwing.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Aadhaar OTPs are valid for 10 minutes at UIDAI; an older request cannot be verified. */
export const AADHAAR_OTP_TTL_MS = 10 * 60 * 1000;

export interface VerificationLogEntry {
  user_id: string | null;
  type: VerificationLogType | null;
  vendor: VerificationLogVendor;
  action: VerificationLogAction;
  outcome: VerificationLogOutcome;
  message?: string;
  detail_last4?: string;
  test_mode?: boolean;
  reference_id?: string;
  actor_id?: string | null;
}

const oid = (id: string | null | undefined) => (id && Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null);

export async function logVerification(entry: VerificationLogEntry): Promise<void> {
  try {
    await VerificationLogModel.create({
      ...entry,
      message: (entry.message ?? '').slice(0, 500),
      user_id: oid(entry.user_id),
      actor_id: oid(entry.actor_id ?? entry.user_id),
    });
  } catch (error) {
    logs.server.error('verification', 'log-write', { user_id: entry.user_id, action: entry.action, error });
  }
}

/** Vendor calls (PAN checks, Aadhaar OTPs) this person started in the last 24 hours. */
export const vendorCallsToday = (userId: string) =>
  VerificationLogModel.countDocuments({
    user_id: new Types.ObjectId(userId),
    action: { $in: VENDOR_BILLED_ACTIONS },
    created_at: { $gte: new Date(Date.now() - DAY_MS) },
  });

/** The person's latest Aadhaar OTP that is still young enough to verify, or null. */
export async function pendingAadhaarOtp(userId: string) {
  const row = await VerificationLogModel.findOne({
    user_id: new Types.ObjectId(userId),
    action: 'AADHAAR_OTP',
    outcome: 'SENT',
    used_at: null,
    created_at: { $gte: new Date(Date.now() - AADHAAR_OTP_TTL_MS) },
  })
    .sort({ created_at: -1 })
    .select('+reference_id vendor detail_last4 test_mode created_at')
    .lean<{ _id: unknown; vendor: VerificationLogVendor; reference_id: string; detail_last4: string; test_mode: boolean; created_at: Date }>();
  return row?.reference_id ? row : null;
}

/** An OTP is good for one verify: mark it used so a replay cannot reach the vendor again. */
export const consumeAadhaarOtp = (logId: unknown) =>
  VerificationLogModel.updateOne({ _id: logId, used_at: null }, { $set: { used_at: new Date(), reference_id: '' } });

/** Allowlists for verificationLogsTable (DUNCIT TABLE CONTRACT v1). */
const LOG_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['message', 'detail_last4'],
  sortFields: { created_at: 'created_at', vendor: 'vendor', action: 'action', outcome: 'outcome', type: 'type' },
  filterFields: {
    vendor: { type: 'enum' },
    action: { type: 'enum' },
    outcome: { type: 'enum' },
    type: { type: 'enum' },
    test_mode: { type: 'boolean' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

type LogRow = {
  _id: unknown;
  user_id?: Types.ObjectId | null;
  actor_id?: Types.ObjectId | null;
  type?: string | null;
  vendor: string;
  action: string;
  outcome: string;
  message?: string | null;
  detail_last4?: string | null;
  test_mode?: boolean | null;
  created_at?: Date | null;
};

export const toLogPub = (doc: LogRow) => ({
  id: String(doc._id),
  user_id: doc.user_id ? String(doc.user_id) : null,
  actor_id: doc.actor_id ? String(doc.actor_id) : null,
  type: doc.type ?? null,
  vendor: doc.vendor,
  action: doc.action,
  outcome: doc.outcome,
  message: doc.message ?? '',
  detail_last4: doc.detail_last4 ?? '',
  test_mode: Boolean(doc.test_mode),
  created_at: doc.created_at ? doc.created_at.toISOString() : '',
});

/** Names for the people on one page, in one read. */
async function namesOf(ids: readonly (Types.ObjectId | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (unique.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: unique } })
    .select('profile.first_name profile.last_name')
    .lean<{ _id: unknown; profile?: { first_name?: string | null; last_name?: string | null } | null }[]>();
  return new Map(users.map((u) => [String(u._id), [u.profile?.first_name, u.profile?.last_name].filter(Boolean).join(' ')]));
}

/** One page of the trail, newest first; `userId` narrows it to one person (user details, CRM). */
export async function verificationLogsTable(input: TableQueryInput | null | undefined, userId?: string | null) {
  const base = userId ? { user_id: oid(userId) ?? new Types.ObjectId() } : {};
  const { docs, total, page, page_size } = await runTableQuery<LogRow>(VerificationLogModel, base, input, LOG_TABLE_CONFIG);
  const names = await namesOf(docs.flatMap((doc) => [doc.user_id, doc.actor_id]));
  const rows = docs.map((doc) => {
    const pub = toLogPub(doc);
    return {
      ...pub,
      user_name: pub.user_id ? (names.get(pub.user_id) ?? '') : '',
      actor_name: pub.actor_id ? (names.get(pub.actor_id) ?? '') : '',
    };
  });
  return { rows, total, page, page_size };
}
