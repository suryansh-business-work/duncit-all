import { describe, expect, it } from 'vitest';
import { BANK_RECORD_SOURCES, canStartRecordCheck, RECORD_CHECK_META } from '../src/recordCheck';

describe('canStartRecordCheck', () => {
  it('lets a checkable account that is not running or verified be checked', () => {
    expect(canStartRecordCheck({ can_check: true, status: 'NOT_VERIFIED' })).toBe(true);
    expect(canStartRecordCheck({ can_check: true, status: 'NAME_MISMATCH' })).toBe(true);
    expect(canStartRecordCheck({ can_check: true, status: 'FAILED' })).toBe(true);
  });

  it('never offers a second ₹1 while one is running or after the account is verified', () => {
    expect(canStartRecordCheck({ can_check: true, status: 'IN_PROGRESS' })).toBe(false);
    expect(canStartRecordCheck({ can_check: true, status: 'VERIFIED' })).toBe(false);
  });

  it('offers nothing while the saved details are incomplete', () => {
    expect(canStartRecordCheck({ can_check: false, status: 'NOT_VERIFIED' })).toBe(false);
  });
});

describe('record check tables', () => {
  it('names the four partner records that can be checked', () => {
    expect(BANK_RECORD_SOURCES).toEqual(['HOST', 'VENUE', 'ECOMM_BRAND', 'CLUB_ADMIN']);
  });

  it('gives every status a label key and a tone', () => {
    expect(Object.keys(RECORD_CHECK_META).sort()).toEqual(['COMPLETED', 'FAILED', 'IN_PROGRESS', 'NAME_MISMATCH', 'NOT_VERIFIED', 'VERIFIED']);
    expect(RECORD_CHECK_META.VERIFIED.tone).toBe('success');
    expect(RECORD_CHECK_META.FAILED.tone).toBe('error');
  });
});
