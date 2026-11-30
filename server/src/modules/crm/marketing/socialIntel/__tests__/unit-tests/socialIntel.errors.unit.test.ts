import { SocialApiError } from '../../../social/providers/http';
import { codeOf, diagnoseError, diagnostic } from '../../socialIntel.errors';
import { API_DIAGNOSTICS } from '../../socialIntel.types';

/**
 * A failed Business Discovery call becomes a diagnostic a person can act on.
 * 110/2207013 (personal account OR no such username) is UNVERIFIABLE_PROFILE —
 * never a verdict that the profile is fake — and nothing carries a token.
 */

const meta = (code: number | undefined, subcode?: number, status = 400, expired = false) =>
  new SocialApiError('Instagram', status, 'Meta said no', expired, { code, subcode, traceId: 'AbC123' });

describe('codeOf', () => {
  it('reads 110/2207013 and 100/33 as an unverifiable profile, not an API failure', () => {
    expect(codeOf(meta(110, 2207013))).toBe('UNVERIFIABLE_PROFILE');
    expect(codeOf(meta(100, 33))).toBe('UNVERIFIABLE_PROFILE');
    expect(API_DIAGNOSTICS.has('UNVERIFIABLE_PROFILE')).toBe(false);
  });

  it('separates an expired token from one that must be re-authorised', () => {
    expect(codeOf(meta(190, 463))).toBe('TOKEN_EXPIRED');
    expect(codeOf(meta(190, 460))).toBe('REAUTHORIZATION_REQUIRED');
    expect(codeOf(meta(undefined, undefined, 401, true))).toBe('REAUTHORIZATION_REQUIRED');
  });

  it('names missing permissions, rate limits (including business-use-case ones) and temporary failures', () => {
    expect(codeOf(meta(10))).toBe('PERMISSION_MISSING');
    expect(codeOf(meta(200))).toBe('PERMISSION_MISSING');
    expect(codeOf(meta(4))).toBe('RATE_LIMITED');
    expect(codeOf(meta(613))).toBe('RATE_LIMITED');
    expect(codeOf(meta(80002))).toBe('RATE_LIMITED');
    expect(codeOf(meta(2))).toBe('TEMPORARY_ERROR');
    expect(codeOf(meta(undefined, undefined, 503))).toBe('TEMPORARY_ERROR');
  });

  it('calls a policy block or an unknown refusal API_RESTRICTED', () => {
    expect(codeOf(meta(368))).toBe('API_RESTRICTED');
    expect(codeOf(meta(999))).toBe('API_RESTRICTED');
    expect(codeOf(meta(undefined, undefined, 400))).toBe('API_RESTRICTED');
  });
});

describe('diagnoseError', () => {
  it('keeps Meta’s code, subcode and request id, and its words without the service prefix', () => {
    const d = diagnoseError(meta(4), new Date('2026-11-29T00:00:00Z'));
    expect(d).toMatchObject({ code: 'RATE_LIMITED', meta_code: 4, meta_subcode: null, trace_id: 'AbC123', retryable: true, at: '2026-11-29T00:00:00.000Z', provider: 'INSTAGRAM_BUSINESS_DISCOVERY' });
    expect(d.message).toContain('Meta said: Meta said no');
    expect(d.message).not.toContain('Instagram:');
  });

  it('treats a network failure (no Meta answer) as temporary', () => {
    expect(diagnoseError(new TypeError('fetch failed'))).toMatchObject({ code: 'TEMPORARY_ERROR', retryable: true, meta_code: null });
  });

  it('never says a profile is fake', () => {
    expect(diagnostic('UNVERIFIABLE_PROFILE').message).toContain('does not mean the profile is fake');
    expect(diagnostic('UNVERIFIABLE_PROFILE').retryable).toBe(false);
  });
});
