/**
 * The bank card's states: when "Check status" shows, which note sits under the
 * chip, and when the daily ₹1-check cap stops the form.
 */
import { describe, expect, it } from 'vitest';

import {
  ALL_VERIFICATION_TYPES,
  bankAttemptsExhausted,
  bankCheckNoteKey,
  isBankCheckInProgress,
  VERIFICATION_LABEL_KEYS,
} from '../src';

describe('ALL_VERIFICATION_TYPES', () => {
  it('lists the three original types first, then the two numbers, then the KYC ones, each with a label', () => {
    expect([...ALL_VERIFICATION_TYPES]).toEqual(['IDENTITY', 'ADDRESS', 'EMAIL', 'PHONE', 'WHATSAPP', 'AADHAAR', 'PAN', 'BANK_ACCOUNT']);
    for (const type of ALL_VERIFICATION_TYPES) expect(VERIFICATION_LABEL_KEYS[type]).toMatch(/^verification\.type/);
  });
});

describe('isBankCheckInProgress', () => {
  it('is true only while a pending row waits on the bank', () => {
    expect(isBankCheckInProgress({ status: 'PENDING', bank_check: { state: 'IN_PROGRESS' } })).toBe(true);
    expect(isBankCheckInProgress({ status: 'PENDING', bank_check: { state: 'MISMATCH' } })).toBe(false);
    expect(isBankCheckInProgress({ status: 'APPROVED', bank_check: { state: 'IN_PROGRESS' } })).toBe(false);
    expect(isBankCheckInProgress({ status: 'PENDING', bank_check: null })).toBe(false);
  });
});

describe('bankCheckNoteKey', () => {
  it('says the bank is confirming while the check runs', () => {
    expect(bankCheckNoteKey({ status: 'PENDING', bank_check: { state: 'IN_PROGRESS' } })).toBe('verification.bankChecking');
  });

  it('says a different name waits for the team on a mismatch', () => {
    expect(bankCheckNoteKey({ status: 'PENDING', bank_check: { state: 'MISMATCH' } })).toBe('verification.bankMismatch');
  });

  it('says the bank confirmed an approved account', () => {
    expect(bankCheckNoteKey({ status: 'APPROVED', bank_check: { state: 'MATCHED' } })).toBe('verification.bankMatched');
  });

  it('adds nothing to a failed or empty row — the reject reason already explains it', () => {
    expect(bankCheckNoteKey({ status: 'REJECTED', bank_check: { state: 'FAILED' } })).toBeNull();
    expect(bankCheckNoteKey({ status: 'NOT_SUBMITTED' })).toBeNull();
    expect(bankCheckNoteKey({ status: 'PENDING', bank_check: { state: 'FAILED' } })).toBeNull();
  });
});

describe('bankAttemptsExhausted', () => {
  it('is true only at zero checks left', () => {
    expect(bankAttemptsExhausted({ status: 'NOT_SUBMITTED', bank_attempts_left: 0 })).toBe(true);
    expect(bankAttemptsExhausted({ status: 'NOT_SUBMITTED', bank_attempts_left: 2 })).toBe(false);
  });

  it('does not treat an unknown count as zero', () => {
    expect(bankAttemptsExhausted({ status: 'NOT_SUBMITTED', bank_attempts_left: null })).toBe(false);
    expect(bankAttemptsExhausted({ status: 'NOT_SUBMITTED' })).toBe(false);
  });
});
