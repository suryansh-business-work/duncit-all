/**
 * The status table is what three surfaces agree on, so these assert the rules
 * a card reads rather than the sentences it renders: which statuses turn the
 * tick on, which take the action control away, and which row may show a reason.
 */
import { describe, expect, it } from 'vitest';

import {
  CONTACT_NUMBER_COPY,
  isContactField,
  isVerificationLocked,
  isVerificationSettled,
  rejectReasonOf,
  STATUS_META,
  TONE_CHIP_COLOR,
  TONE_HEX,
  uploadLabelKey,
  vendorCheckNoteKey,
  VERIFICATION_LABEL_KEYS,
  type VerificationStatus,
} from '../src';
import { fallbackT } from '../src/mui';

const ALL_STATUSES: VerificationStatus[] = [
  'NOT_SUBMITTED',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'VERIFIED_BY_APP',
];

describe('label keys', () => {
  it('names every verification type through the catalogue, never a literal', () => {
    expect(VERIFICATION_LABEL_KEYS).toEqual({
      IDENTITY: 'verification.typeIdentity',
      ADDRESS: 'verification.typeAddress',
      EMAIL: 'verification.typeEmail',
      PHONE: 'verification.typePhone',
      WHATSAPP: 'verification.typeWhatsapp',
      AADHAAR: 'verification.typeAadhaar',
      PAN: 'verification.typePan',
      BANK_ACCOUNT: 'verification.typeBankAccount',
    });
  });

  it('knows the two rows a code proves, and words each by its own channel', () => {
    expect(isContactField('PHONE')).toBe(true);
    expect(isContactField('WHATSAPP')).toBe(true);
    expect(isContactField('EMAIL')).toBe(false);
    expect(fallbackT(CONTACT_NUMBER_COPY.PHONE.sentKey)).toBe('Code sent by SMS to');
    expect(fallbackT(CONTACT_NUMBER_COPY.WHATSAPP.sentKey)).toBe('Code sent on WhatsApp to');
    expect(fallbackT(CONTACT_NUMBER_COPY.WHATSAPP.missingKey)).toBe('Add your WhatsApp number in your profile, then verify it here.');
  });

  it('gives every status a key and a tone both palettes can render', () => {
    for (const status of ALL_STATUSES) {
      const meta = STATUS_META[status];
      expect(meta.labelKey.startsWith('verification.status')).toBe(true);
      expect(TONE_CHIP_COLOR[meta.tone]).toBeTruthy();
      expect(TONE_HEX[meta.tone]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('isVerificationSettled', () => {
  it('is true only once an admin approved it or the app verified it', () => {
    expect(isVerificationSettled('APPROVED')).toBe(true);
    expect(isVerificationSettled('VERIFIED_BY_APP')).toBe(true);
    expect(isVerificationSettled('PENDING')).toBe(false);
    expect(isVerificationSettled('REJECTED')).toBe(false);
    expect(isVerificationSettled('NOT_SUBMITTED')).toBe(false);
  });
});

describe('isVerificationLocked', () => {
  it('hides the control while approved or under review', () => {
    expect(isVerificationLocked('APPROVED')).toBe(true);
    expect(isVerificationLocked('PENDING')).toBe(true);
  });

  it('leaves the control open on a first submission and after a rejection', () => {
    expect(isVerificationLocked('NOT_SUBMITTED')).toBe(false);
    expect(isVerificationLocked('REJECTED')).toBe(false);
  });

  it('is not the same rule as settled — a rejected row is neither', () => {
    expect(isVerificationLocked('REJECTED')).toBe(false);
    expect(isVerificationSettled('REJECTED')).toBe(false);
    // …while PENDING locks without being settled, which is the pair that made
    // the two copies of this rule drift apart.
    expect(isVerificationLocked('PENDING')).toBe(true);
    expect(isVerificationSettled('PENDING')).toBe(false);
  });
});

describe('rejectReasonOf', () => {
  it('returns the reason on a rejected row', () => {
    expect(rejectReasonOf({ status: 'REJECTED', reject_reason: 'Blurred document' })).toBe(
      'Blurred document',
    );
  });

  it('returns null when a rejected row carries no reason', () => {
    expect(rejectReasonOf({ status: 'REJECTED', reject_reason: null })).toBeNull();
  });

  it('never leaks a stale reason once the row moves on', () => {
    expect(rejectReasonOf({ status: 'PENDING', reject_reason: 'Blurred document' })).toBeNull();
    expect(rejectReasonOf({ status: 'APPROVED', reject_reason: 'Blurred document' })).toBeNull();
  });
});

describe('uploadLabelKey', () => {
  it('reads as a first upload only before anything was submitted', () => {
    expect(uploadLabelKey('NOT_SUBMITTED')).toBe('verification.upload');
  });

  it('reads as a replacement once a document exists', () => {
    expect(uploadLabelKey('REJECTED')).toBe('verification.reupload');
    expect(uploadLabelKey('APPROVED')).toBe('verification.reupload');
  });
});

describe('vendorCheckNoteKey', () => {
  it('has nothing to say before any vendor check', () => {
    expect(vendorCheckNoteKey({ status: 'PENDING', vendor_check: null })).toBeNull();
    expect(vendorCheckNoteKey({ status: 'PENDING' })).toBeNull();
  });

  it('says matched only on an approved, matched row', () => {
    expect(vendorCheckNoteKey({ status: 'APPROVED', vendor_check: { state: 'MATCHED', registered_name: 'A' } })).toBe('verification.vendorMatched');
  });

  it('says the team will look at a pending mismatch, error or check in progress', () => {
    expect(vendorCheckNoteKey({ status: 'PENDING', vendor_check: { state: 'MISMATCH', registered_name: 'A' } })).toBe('verification.vendorMismatch');
    expect(vendorCheckNoteKey({ status: 'PENDING', vendor_check: { state: 'ERROR', registered_name: null } })).toBe('verification.vendorPending');
    expect(vendorCheckNoteKey({ status: 'PENDING', vendor_check: { state: 'IN_PROGRESS', registered_name: null } })).toBe('verification.vendorPending');
  });

  it('goes quiet once an admin has decided', () => {
    expect(vendorCheckNoteKey({ status: 'REJECTED', vendor_check: { state: 'MISMATCH', registered_name: 'A' } })).toBeNull();
    expect(vendorCheckNoteKey({ status: 'APPROVED', vendor_check: { state: 'MISMATCH', registered_name: 'A' } })).toBeNull();
  });
});
