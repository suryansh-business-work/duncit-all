import { describe, expect, it } from 'vitest';
import {
  CRM_CALL_PROVIDER_FIELD_KEYS,
  crmConfiguredProviders,
  crmFormatCallCost,
  crmNotConfiguredProvider,
  crmPickCallProvider,
  crmProviderRealtimeAi,
  crmProviderSetup,
  crmProviderSupportsHold,
  crmProviderTechSection,
  crmRealtimeVoiceName,
  isCrmCallProvider,
  type CrmCallSetupLike,
} from '../src';

/** Picking the carrier of a CRM call (Twilio or Vobiz), the same way in the CRM portal and the CRM app. */

const twilio = { provider: 'TWILIO' as const, configured: true, missing: [], from_number: '+14155550100', supports_hold: true, realtime_ai: false };
const vobiz = { provider: 'VOBIZ' as const, configured: true, missing: [], from_number: '+918071000000', supports_hold: false, realtime_ai: true };
const both: CrmCallSetupLike = { configured: true, provider: 'VOBIZ', providers: [twilio, vobiz] };

describe('crmPickCallProvider', () => {
  it('keeps a picked carrier that can place calls', () => {
    expect(crmPickCallProvider(both, 'TWILIO')).toBe('TWILIO');
  });

  it('falls back to the default when the picked carrier is not set up', () => {
    const setup: CrmCallSetupLike = { ...both, providers: [{ ...twilio, configured: false, missing: ['auth_token'] }, vobiz] };
    expect(crmPickCallProvider(setup, 'TWILIO')).toBe('VOBIZ');
  });

  it('uses the default when nothing is picked, and null when the server sends no carriers', () => {
    expect(crmPickCallProvider(both)).toBe('VOBIZ');
    expect(crmPickCallProvider({ configured: true })).toBeNull();
    expect(crmPickCallProvider(null, 'VOBIZ')).toBeNull();
  });
});

describe('carrier capabilities', () => {
  it('lists only the carriers that can place calls', () => {
    expect(crmConfiguredProviders(both)).toEqual(['TWILIO', 'VOBIZ']);
    expect(crmConfiguredProviders({ configured: false, providers: [{ ...vobiz, configured: false, missing: ['auth_id'] }] })).toEqual([]);
    expect(crmConfiguredProviders(undefined)).toEqual([]);
  });

  it('says mute/hold only work on Twilio and real-time AI only on Vobiz', () => {
    expect(crmProviderSupportsHold(both, 'TWILIO')).toBe(true);
    expect(crmProviderSupportsHold(both, 'VOBIZ')).toBe(false);
    expect(crmProviderRealtimeAi(both, 'VOBIZ')).toBe(true);
    expect(crmProviderRealtimeAi(both, 'TWILIO')).toBe(false);
  });

  it('treats an older server with no carrier list as Twilio-like: hold works, no real-time AI', () => {
    expect(crmProviderSupportsHold({ configured: true }, null)).toBe(true);
    expect(crmProviderRealtimeAi({ configured: true }, null)).toBe(false);
    expect(crmProviderSetup({ configured: true }, 'VOBIZ')).toBeNull();
  });
});

describe('crmNotConfiguredProvider', () => {
  it('names the carrier a refusal is about, and nothing for other codes', () => {
    expect(crmNotConfiguredProvider('TWILIO_NOT_CONFIGURED')).toBe('TWILIO');
    expect(crmNotConfiguredProvider('VOBIZ_NOT_CONFIGURED')).toBe('VOBIZ');
    expect(crmNotConfiguredProvider('VOBIZ_REJECTED')).toBeNull();
    expect(crmNotConfiguredProvider(null)).toBeNull();
  });

  it('points each carrier at its own Tech portal section and fields', () => {
    expect(crmProviderTechSection('VOBIZ')).toBe('VOBIZ');
    expect(Object.keys(CRM_CALL_PROVIDER_FIELD_KEYS.VOBIZ)).toEqual(['auth_id', 'auth_token', 'phone_number']);
    expect(Object.keys(CRM_CALL_PROVIDER_FIELD_KEYS.TWILIO)).toEqual(['account_sid', 'auth_token', 'phone_number']);
  });

  it('accepts only the two carrier names', () => {
    expect(isCrmCallProvider('VOBIZ')).toBe(true);
    expect(isCrmCallProvider('vobiz')).toBe(false);
    expect(isCrmCallProvider(undefined)).toBe(false);
  });
});

describe('crmFormatCallCost', () => {
  it('formats a cost in its currency', () => {
    expect(crmFormatCallCost(1.25, 'INR')).toBe('₹1.25');
    expect(crmFormatCallCost(0.4567, 'inr')).toBe('₹0.4567');
  });

  it('is empty until a cost is known, and plain for a missing or odd currency', () => {
    expect(crmFormatCallCost(null, 'INR')).toBe('');
    expect(crmFormatCallCost(Number.NaN, 'INR')).toBe('');
    expect(crmFormatCallCost(2, '')).toBe('2.00');
    expect(crmFormatCallCost(2, 'rupees')).toBe('2.00');
    expect(crmFormatCallCost(2, null)).toBe('2.00');
  });

  it('shows the amount beside the code when the locale cannot format it', () => {
    expect(crmFormatCallCost(1.5, 'INR', 'not a locale!')).toBe('1.50 INR');
  });
});

describe('crmRealtimeVoiceName', () => {
  it('capitalises a Sarvam speaker name', () => {
    expect(crmRealtimeVoiceName('priya')).toBe('Priya');
    expect(crmRealtimeVoiceName('')).toBe('');
  });
});
