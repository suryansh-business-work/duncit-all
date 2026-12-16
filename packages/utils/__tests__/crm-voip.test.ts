import { describe, expect, it } from 'vitest';
import {
  CRM_VOIP_ERRORS,
  CRM_VOIP_ERROR_KEYS,
  CRM_VOIP_LOG_HEADER,
  crmCanStartInAppCall,
  crmDefaultTalkFrom,
  crmVoipDestination,
  crmVoipErrorFromCause,
  crmVoipOffersPhone,
  crmVoipRefreshDelayMs,
  crmVoipUri,
  isCrmTalkFrom,
} from '../src';

/** In-app calling, read the same way by the CRM portal and the Duncit CRM app. */

describe('the log header', () => {
  it('is an X-VH header, the only kind Vobiz forwards to the answer URL', () => {
    expect(CRM_VOIP_LOG_HEADER.startsWith('X-VH-')).toBe(true);
    // Vobiz allows letters, digits and dashes after the prefix.
    expect(/^[A-Za-z0-9-]{1,19}$/.test(CRM_VOIP_LOG_HEADER.slice(5))).toBe(true);
  });
});

describe('talk from', () => {
  it('knows the browser and the phone only', () => {
    expect(isCrmTalkFrom('IN_APP')).toBe(true);
    expect(isCrmTalkFrom('PHONE')).toBe(true);
    expect(isCrmTalkFrom('in_app')).toBe(false);
    expect(isCrmTalkFrom(undefined)).toBe(false);
  });

  it('defaults to the browser when in-app calling is available, keeping a saved choice', () => {
    expect(crmDefaultTalkFrom(true)).toBe('IN_APP');
    expect(crmDefaultTalkFrom(true, 'PHONE')).toBe('PHONE');
    expect(crmDefaultTalkFrom(true, 'garbage')).toBe('IN_APP');
  });

  it('stays on the phone when the server does not offer in-app calling (or is older and says nothing)', () => {
    expect(crmDefaultTalkFrom(false, 'IN_APP')).toBe('PHONE');
    expect(crmDefaultTalkFrom(null)).toBe('PHONE');
    expect(crmDefaultTalkFrom(undefined, 'IN_APP')).toBe('PHONE');
  });
});

describe('crmVoipErrorFromCause', () => {
  it.each([
    ['User Denied Media Access', 'MIC_DENIED'],
    [{ name: 'NotAllowedError', message: 'Permission denied' }, 'MIC_DENIED'],
    [{ name: 'NotFoundError' }, 'NO_MIC'],
    ['NotReadableError', 'NO_MIC'],
    ['WebRTC Error', 'NOT_SUPPORTED'],
    ['INVALID_ACCESS_TOKEN', 'TOKEN'],
    ['ACCESS_TOKEN_EXPIRED', 'TOKEN'],
    ['Authentication Error', 'TOKEN'],
    ['Connection Error', 'NETWORK'],
    ['RTP Timeout', 'NETWORK'],
    ['Busy', 'BUSY'],
    ['No Answer', 'NO_ANSWER'],
    ['Unavailable', 'NO_ANSWER'],
    ['Rejected', 'REJECTED'],
    ['Something odd', 'FAILED'],
    ['', 'FAILED'],
    [null, 'FAILED'],
  ])('reads %p as %s', (cause, expected) => {
    expect(crmVoipErrorFromCause(cause)).toBe(expected);
  });

  it('has a message for every error', () => {
    for (const error of CRM_VOIP_ERRORS) expect(CRM_VOIP_ERROR_KEYS[error]).toMatch(/^crm\.call\.voip\.error/);
  });
});

describe('crmVoipOffersPhone', () => {
  it('offers "My phone" when the agent’s own side failed, not when the lead did not pick up', () => {
    for (const error of ['MIC_DENIED', 'NO_MIC', 'NOT_SUPPORTED', 'NOT_REGISTERED', 'TOKEN', 'NETWORK'] as const) {
      expect(crmVoipOffersPhone(error)).toBe(true);
    }
    for (const error of ['BUSY', 'NO_ANSWER', 'REJECTED', 'FAILED'] as const) expect(crmVoipOffersPhone(error)).toBe(false);
    expect(crmVoipOffersPhone(null)).toBe(false);
  });
});

describe('crmVoipRefreshDelayMs', () => {
  const now = Date.parse('2026-12-16T10:00:00Z');

  it('renews five minutes before the token expires', () => {
    expect(crmVoipRefreshDelayMs('2026-12-16T14:00:00Z', now)).toBe(4 * 3600_000 - 5 * 60_000);
  });

  it('never waits less than 30 seconds, even for a token about to lapse or a missing expiry', () => {
    expect(crmVoipRefreshDelayMs('2026-12-16T10:01:00Z', now)).toBe(30_000);
    expect(crmVoipRefreshDelayMs(null, now)).toBe(30_000);
    expect(crmVoipRefreshDelayMs('not a date', now)).toBe(30_000);
  });

  it('reads the clock when no time is given', () => {
    expect(crmVoipRefreshDelayMs(new Date(Date.now() + 3600_000).toISOString())).toBeGreaterThan(50 * 60_000);
  });
});

describe('addresses', () => {
  it('names the SIP user a token client registers as', () => {
    expect(crmVoipUri('u1_MA9')).toBe('sip:u1_MA9@registrar.vobiz.ai');
  });

  it('dials the lead’s digits, or a placeholder the answer URL ignores', () => {
    expect(crmVoipDestination('+91 98765-43210')).toBe('919876543210');
    expect(crmVoipDestination('')).toBe('lead');
  });
});

describe('crmCanStartInAppCall', () => {
  const setup = { configured: true, from_number: '+917965862957' };

  it('is ready with a set-up carrier, a contact number and a signed-in phone, no agent phone needed', () => {
    expect(crmCanStartInAppCall(setup, '9876543210', 'ready')).toBe(true);
  });

  it('waits while the phone is signing in, on a call or failed', () => {
    for (const state of ['off', 'registering', 'calling', 'connected', 'error'] as const) {
      expect(crmCanStartInAppCall(setup, '9876543210', state)).toBe(false);
    }
  });

  it('refuses a carrier that is not set up, has no Call From number, or a contact with no number', () => {
    expect(crmCanStartInAppCall({ ...setup, configured: false }, '9876543210', 'ready')).toBe(false);
    expect(crmCanStartInAppCall({ ...setup, from_number: null }, '9876543210', 'ready')).toBe(false);
    expect(crmCanStartInAppCall(setup, '  ', 'ready')).toBe(false);
    expect(crmCanStartInAppCall(setup, null, 'ready')).toBe(false);
    expect(crmCanStartInAppCall(undefined, '9876543210', 'ready')).toBe(false);
  });
});
