import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';

import { UserModel } from '@modules/access/user/user.model';
import {
  LEGACY_VERIFICATION_TYPES,
  UserVerificationModel,
  VERIFICATION_TYPES,
  type UserVerificationDoc,
  type VerificationType,
} from './verification.model';
import { applyTableQueryInMemory, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { BankAccountInput } from '@modules/finance/finance/bankAccount';
import { claimForSubmit } from './verification.claim';
import { detailsOf, toPub, type ViewOptions } from './verification.view';
import { aadhaarLast4, cleanPan } from './verification.kyc';
import { attemptsLeftToday, refreshBankCheck, startBankCheck } from './verification.bank';
import { checkPanWithVendor, panVendorFor, requestAadhaarOtp, verifyAadhaarOtp } from './verification.vendor';
import { activeKycVendor, kycVendorDailyAttempts } from './verification.settings';
import { KYC_ADAPTERS } from './kycVendor/kycVendor.config';
import { logVerification, vendorCallsToday } from './verificationLog.service';
import { confirmNumberOtp, CONTACT_USER_FIELDS, contactRow, requestNumberOtp, type ContactField, type ContactUser } from './verification.contact';

type AddressInput = {
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pincode: string;
  country?: string | null;
};

/** Allowlists for the shared table engine (userVerificationsTable — DUNCIT TABLE
 * CONTRACT v1). The dataset is COMPUTED (one row per VERIFICATION_TYPES entry),
 * so it pages in memory; type_rank keeps the catalog order as the default sort,
 * matching the review UI. */
const VERIFICATION_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['type', 'status'],
  sortFields: {
    type: 'type',
    status: 'status',
    details: 'details',
    reviewed_at: 'reviewed_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    type: { type: 'enum' },
    status: { type: 'enum' },
    details: { type: 'string' },
  },
  defaultSort: { type_rank: 1 },
};

/** The types an admin approves or rejects. EMAIL, PHONE and WHATSAPP are settled by a code. */
const REVIEWABLE = new Set<VerificationType>(['IDENTITY', 'ADDRESS', 'AADHAAR', 'PAN', 'BANK_ACCOUNT']);

/** The KYC types whose approval is final: an approved PAN or Aadhaar is not replaced. */
const LOCK_APPROVED = { lockApproved: true };

function assertType(type: string): asserts type is VerificationType {
  if (!(VERIFICATION_TYPES as readonly string[]).includes(type)) {
    throw new GraphQLError('Invalid verification type', { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

function validateDocumentUrl(url: string) {
  if (!url || !/^https?:\/\//i.test(url)) {
    throw new GraphQLError('Upload a document through the picker first', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

/** What a fresh document submission resets on the row. */
const freshSubmission = (documentUrl: string) => ({
  status: 'PENDING',
  document_url: documentUrl,
  reject_reason: null,
  reviewed_by: null,
  reviewed_at: null,
});

/** The asked-for types in catalogue order; none named means the legacy three old apps can draw. */
function typesWanted(types?: readonly string[] | null): VerificationType[] {
  if (!types?.length) return [...LEGACY_VERIFICATION_TYPES];
  const wanted = new Set(types);
  return VERIFICATION_TYPES.filter((type) => wanted.has(type));
}

export const verificationService = {
  // The type list for a user. Missing rows are NOT_SUBMITTED; EMAIL, PHONE and
  // WHATSAPP derive their terminal VERIFIED_BY_APP status from the user document.
  async listForUser(userId: string, types?: readonly string[] | null, options: ViewOptions = {}) {
    if (!Types.ObjectId.isValid(userId)) return [];
    const oid = new Types.ObjectId(userId);
    const wanted = typesWanted(types);
    const [docs, user, attemptsLeft] = await Promise.all([
      UserVerificationModel.find({ user_id: oid, type: { $in: wanted } }),
      UserModel.findById(oid).select(`auth.is_email_verified ${CONTACT_USER_FIELDS}`).lean<ContactUser & { auth?: { is_email_verified?: boolean } }>(),
      wanted.includes('BANK_ACCOUNT') ? attemptsLeftToday(userId) : Promise.resolve(null),
    ]);
    const byType = new Map(docs.map((d) => [d.type as VerificationType, d as UserVerificationDoc]));
    const emailVerified = Boolean(user?.auth?.is_email_verified);

    return wanted.map((type) => {
      // EMAIL is verified by the app at login — terminal, never a stored row.
      if (type === 'EMAIL') {
        return { ...toPub(type, null), status: emailVerified ? 'VERIFIED_BY_APP' : 'NOT_SUBMITTED' };
      }
      if (type === 'PHONE' || type === 'WHATSAPP') return contactRow(type, user, options);
      const pub = toPub(type, byType.get(type), options);
      return type === 'BANK_ACCOUNT' ? { ...pub, bank_attempts_left: attemptsLeft } : pub;
    });
  },

  /** Server-side table page over a user's verification rows — every type, numbers
   * unmasked, for the admin review — paged with the shared in-memory engine. */
  async tableForUser(userId: string, input?: TableQueryInput | null) {
    const rows = await this.listForUser(userId, VERIFICATION_TYPES, { reveal: true });
    const ranked = rows.map((row, index) => ({ ...row, details: detailsOf(row), type_rank: index }));
    return applyTableQueryInMemory(ranked, input, VERIFICATION_TABLE_CONFIG);
  },

  /** One type's row for the signed-in user, as myVerifications shows it. */
  async mine(userId: string, type: VerificationType) {
    const [row] = await this.listForUser(userId, [type]);
    return row;
  },

  async submit(userId: string, type: string, documentUrl: string) {
    assertType(type);
    if (type !== 'IDENTITY') {
      throw new GraphQLError(type === 'ADDRESS' ? 'Use submitAddressVerification for ADDRESS' : 'Use the mutation for this verification type', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    validateDocumentUrl(documentUrl);
    const doc = await claimForSubmit(userId, type, { ...freshSubmission(documentUrl), address: null });
    return toPub(type, doc);
  },

  async submitAddress(userId: string, input: AddressInput) {
    const doc = await claimForSubmit(userId, 'ADDRESS', {
      ...freshSubmission(''),
      document_url: null,
      address: {
        line1: input.line1,
        line2: input.line2 ?? null,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        country: input.country ?? null,
      },
    });
    return toPub('ADDRESS', doc);
  },

  /** Aadhaar: the card goes to review; of the number only the last four are kept. */
  async submitAadhaar(userId: string, aadhaarNumber: string, documentUrl: string) {
    const last4 = aadhaarLast4(aadhaarNumber);
    validateDocumentUrl(documentUrl);
    const doc = await claimForSubmit(userId, 'AADHAAR', { ...freshSubmission(documentUrl), aadhaar_last4: last4 }, LOCK_APPROVED);
    return toPub('AADHAAR', doc);
  },

  /**
   * PAN: with no vendor active, the number and the card go to an admin. With a
   * vendor, the card is optional: the vendor checks the number against the
   * Income Tax record and the row settles at once (or waits for an admin when
   * the names differ or the vendor cannot answer).
   */
  async submitPan(userId: string, panNumber: string, documentUrl?: string | null) {
    const pan = cleanPan(panNumber);
    if (documentUrl) validateDocumentUrl(documentUrl);
    const vendor = await panVendorFor(userId, Boolean(documentUrl));
    if (!vendor) validateDocumentUrl(documentUrl ?? '');
    const vendorCheck = vendor ? { vendor, state: 'IN_PROGRESS', registered_name: '', failure_reason: '', checked_at: null } : null;
    await claimForSubmit(
      userId,
      'PAN',
      { ...freshSubmission(documentUrl ?? ''), document_url: documentUrl || null, pan_number: pan, vendor_check: vendorCheck },
      LOCK_APPROVED
    );
    if (vendor) await checkPanWithVendor(userId, vendor, pan);
    return this.mine(userId, 'PAN');
  },

  /** Aadhaar by OTP (a vendor with the flow must be active): send the OTP. */
  requestAadhaarOtp(userId: string, aadhaarNumber: string) {
    return requestAadhaarOtp(userId, aadhaarNumber);
  },

  /** Aadhaar by OTP: check the code; the row comes back approved, or pending when the names differ. */
  async verifyAadhaarOtp(userId: string, otp: string) {
    await verifyAadhaarOtp(userId, otp);
    return this.mine(userId, 'AADHAAR');
  },

  /**
   * What the person's verification page may offer right now: whether PAN is
   * checked by a vendor (card optional) and whether Aadhaar can be done by OTP.
   * Never which vendor or any key — only what the forms need.
   */
  async options(userId: string) {
    const vendor = await activeKycVendor();
    if (!vendor) return { pan_auto_check: false, aadhaar_otp: false, vendor_checks_left: null };
    const [cap, used] = await Promise.all([kycVendorDailyAttempts(), vendorCallsToday(userId)]);
    return { pan_auto_check: true, aadhaar_otp: Boolean(KYC_ADAPTERS[vendor].aadhaarOtp), vendor_checks_left: Math.max(0, cap - used) };
  },

  /** Bank account / UPI ID: starts the ₹1 check; the row comes back IN_PROGRESS or settled. */
  async submitBank(userId: string, input: BankAccountInput) {
    await startBankCheck(userId, input);
    return this.mine(userId, 'BANK_ACCOUNT');
  },

  /** Send a code to the account's own phone (SMS, MSG91) or WhatsApp (AiSensy) number. */
  requestNumberOtp(userId: string, field: ContactField) {
    return requestNumberOtp(userId, field);
  },

  /** Check that code; the PHONE / WHATSAPP row comes back verified. */
  confirmNumberOtp(userId: string, field: ContactField, otp: string) {
    return confirmNumberOtp(userId, field, otp);
  },

  /** Ask Razorpay for the answer to a ₹1 check still in progress. */
  async refreshBank(userId: string) {
    await refreshBankCheck(userId);
    return this.mine(userId, 'BANK_ACCOUNT');
  },

  async review(adminId: string, userId: string, type: string, status: string, rejectReason?: string | null) {
    assertType(type);
    if (!REVIEWABLE.has(type)) {
      throw new GraphQLError(`${type} is verified by the app and cannot be reviewed`, {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    if (status !== 'APPROVED' && status !== 'REJECTED') {
      throw new GraphQLError('Status must be APPROVED or REJECTED', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    if (!Types.ObjectId.isValid(userId)) {
      throw new GraphQLError('Invalid user', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    // Only a stored row is a submission (NOT_SUBMITTED is the absence of one),
    // so no upsert: a verdict on a document nobody uploaded approves nothing.
    // A bank account is decided by the ₹1 check; an admin only rules on one
    // under review because the bank-held name did not match — never on a check
    // still in flight, whose answer would otherwise overwrite the verdict.
    const filter: Record<string, unknown> = { user_id: new Types.ObjectId(userId), type };
    if (type === 'BANK_ACCOUNT') Object.assign(filter, { status: 'PENDING', 'bank_check.state': 'MISMATCH' });
    const doc = await UserVerificationModel.findOneAndUpdate(
      filter,
      {
        $set: {
          status,
          reject_reason: status === 'REJECTED' ? (rejectReason ?? null) : null,
          reviewed_by: new Types.ObjectId(adminId),
          reviewed_at: new Date(),
        },
      },
      { new: true }
    );
    if (!doc) {
      const message =
        type === 'BANK_ACCOUNT'
          ? 'Only a bank account whose name did not match is reviewed by hand'
          : 'Nothing has been submitted for this verification yet';
      throw new GraphQLError(message, { extensions: { code: 'NOT_FOUND' } });
    }
    await logVerification({
      user_id: userId,
      actor_id: adminId,
      type: type === 'AADHAAR' || type === 'PAN' || type === 'BANK_ACCOUNT' ? type : null,
      vendor: 'MANUAL',
      action: 'REVIEW',
      outcome: status,
      message: status === 'REJECTED' ? (rejectReason ?? '') : `${type} approved`,
    });
    return toPub(type, doc, { reveal: true });
  },
};
