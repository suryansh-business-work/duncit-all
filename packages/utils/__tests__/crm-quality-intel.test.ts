import { describe, expect, it } from 'vitest';
import {
  CRM_DIAGNOSTIC_KEY,
  CRM_EVIDENCE_CONFIDENCE_KEY,
  CRM_EVIDENCE_METHOD_KEY,
  CRM_FINDING_KIND_KEY,
  CRM_FINDING_SIGNAL_KEY,
  CRM_FINDING_STATUS_KEY,
  CRM_FINDING_STATUS_TONE,
  crmEvidenceFreshness,
  crmFormatDelta,
  crmIsApiDiagnostic,
  crmSplitDiagnostics,
} from '../src/crm-quality-intel';

/** Lead Quality V2 values the portal and the CRM app word and decide the same way. */
describe('crm quality intel', () => {
  it('words every diagnostic, finding, kind, method and confidence the API returns', () => {
    expect(Object.keys(CRM_DIAGNOSTIC_KEY)).toEqual([
      'API_RESTRICTED',
      'PERMISSION_MISSING',
      'TOKEN_EXPIRED',
      'RATE_LIMITED',
      'TEMPORARY_ERROR',
      'INSUFFICIENT_EVIDENCE',
      'CONFLICTING_EVIDENCE',
      'UNVERIFIABLE_PROFILE',
      'REAUTHORIZATION_REQUIRED',
    ]);
    expect(Object.keys(CRM_FINDING_SIGNAL_KEY)).toHaveLength(11);
    expect(Object.keys(CRM_FINDING_STATUS_TONE)).toEqual(Object.keys(CRM_FINDING_STATUS_KEY));
    expect(CRM_FINDING_STATUS_TONE.REVIEW).toBe('warning');
    expect(Object.keys(CRM_FINDING_KIND_KEY)).toEqual(['FACT', 'INFERENCE']);
    expect(Object.keys(CRM_EVIDENCE_METHOD_KEY)).toEqual(['API_METRIC', 'RULES', 'DATABASE', 'WEB', 'MANUAL']);
    expect(Object.keys(CRM_EVIDENCE_CONFIDENCE_KEY)).toEqual(['HIGH', 'MEDIUM', 'LOW']);
  });

  it('keeps API trouble apart from what a diagnostic says about the lead', () => {
    expect(crmIsApiDiagnostic('RATE_LIMITED')).toBe(true);
    expect(crmIsApiDiagnostic('REAUTHORIZATION_REQUIRED')).toBe(true);
    expect(crmIsApiDiagnostic('UNVERIFIABLE_PROFILE')).toBe(false);
    expect(crmIsApiDiagnostic('CONFLICTING_EVIDENCE')).toBe(false);
    const split = crmSplitDiagnostics([{ code: 'TOKEN_EXPIRED' }, { code: 'CONFLICTING_EVIDENCE' }, { code: 'RATE_LIMITED' }]);
    expect(split.api.map((d) => d.code)).toEqual(['TOKEN_EXPIRED', 'RATE_LIMITED']);
    expect(split.evidence.map((d) => d.code)).toEqual(['CONFLICTING_EVIDENCE']);
    expect(crmSplitDiagnostics(null)).toEqual({ api: [], evidence: [] });
  });

  it('calls evidence fresh until it expires, and says nothing for evidence that never does', () => {
    const now = new Date('2026-11-29T00:00:00Z');
    expect(crmEvidenceFreshness('2026-12-10T00:00:00Z', now)).toBe('FRESH');
    expect(crmEvidenceFreshness('2026-11-01T00:00:00Z', now)).toBe('STALE');
    expect(crmEvidenceFreshness(null, now)).toBeNull();
    expect(crmEvidenceFreshness('not a date', now)).toBeNull();
  });

  it('formats a score change with its sign', () => {
    expect(crmFormatDelta(15)).toBe('+15');
    expect(crmFormatDelta(-2.5)).toBe('−2.5');
    expect(crmFormatDelta(0.001)).toBe('0');
  });
});
