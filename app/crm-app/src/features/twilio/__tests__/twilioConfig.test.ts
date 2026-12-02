import {
  carrierConfigPairs,
  carrierFormValues,
  hasSavedToken,
  pickCarrierEntry,
  type CarrierEntry,
} from '../twilioConfig';

const entry = (over: Partial<CarrierEntry> = {}): CarrierEntry => ({
  id: 'e1',
  name: 'Twilio',
  is_default: false,
  is_active: true,
  config: [
    { key: 'account_sid', value: 'AC123' },
    { key: 'auth_token', value: 'secret' },
    { key: 'phone_number', value: '+14155552671' },
  ],
  secrets: [{ key: 'has_auth_token', present: true }],
  ...over,
});

const vobiz = entry({
  name: 'Vobiz',
  config: [
    { key: 'auth_id', value: 'MA_42' },
    { key: 'phone_number', value: '+918071234567' },
    { key: 'agent_phone_number', value: '+919811000001' },
  ],
});

describe('pickCarrierEntry', () => {
  it('prefers the default, then an active entry, then the first, and is null when there is none', () => {
    const inactive = entry({ id: 'a', is_active: false });
    const active = entry({ id: 'b' });
    const def = entry({ id: 'c', is_default: true, is_active: false });
    expect(pickCarrierEntry([inactive, active, def])?.id).toBe('c');
    expect(pickCarrierEntry([inactive, active])?.id).toBe('b');
    expect(pickCarrierEntry([inactive])?.id).toBe('a');
    expect(pickCarrierEntry([])).toBeNull();
    expect(pickCarrierEntry(undefined)).toBeNull();
  });
});

describe('carrierFormValues', () => {
  it('fills the form from a Twilio entry but never puts the token back in it', () => {
    expect(carrierFormValues('TWILIO', entry())).toEqual({
      account: 'AC123',
      auth_token: '',
      phone_number: '+14155552671',
      agent_phone_number: '',
    });
  });

  it('reads the Vobiz account from auth_id, not account_sid', () => {
    expect(carrierFormValues('VOBIZ', vobiz)).toEqual({
      account: 'MA_42',
      auth_token: '',
      phone_number: '+918071234567',
      agent_phone_number: '+919811000001',
    });
    // A Twilio entry read as Vobiz has no auth_id.
    expect(carrierFormValues('VOBIZ', entry()).account).toBe('');
  });

  it('starts blank without an entry', () => {
    expect(carrierFormValues('VOBIZ', null)).toEqual({
      account: '',
      auth_token: '',
      phone_number: '',
      agent_phone_number: '',
    });
  });
});

describe('hasSavedToken', () => {
  it('reads the secret flag, whichever way the key is named', () => {
    expect(hasSavedToken(entry())).toBe(true);
    expect(hasSavedToken(entry({ secrets: [{ key: 'auth_token', present: true }] }))).toBe(true);
    expect(hasSavedToken(entry({ secrets: [{ key: 'has_auth_token', present: false }] }))).toBe(
      false,
    );
    expect(hasSavedToken(null)).toBe(false);
  });
});

describe('carrierConfigPairs', () => {
  it('sends every Twilio field trimmed, and leaves a blank token out so the stored one stays', () => {
    expect(
      carrierConfigPairs('TWILIO', {
        account: ' AC1 ',
        auth_token: '',
        phone_number: '+14155552671',
        agent_phone_number: '',
      }),
    ).toEqual([
      { key: 'account_sid', value: 'AC1' },
      { key: 'phone_number', value: '+14155552671' },
      // An emptied optional number is sent, so clearing it clears it.
      { key: 'agent_phone_number', value: '' },
    ]);
  });

  it('sends a newly typed token, and the Vobiz account under auth_id', () => {
    const pairs = carrierConfigPairs('VOBIZ', {
      account: 'MA_1',
      auth_token: ' new-token ',
      phone_number: '+918071234567',
      agent_phone_number: '+919811000001',
    });
    expect(pairs).toEqual([
      { key: 'auth_id', value: 'MA_1' },
      { key: 'auth_token', value: 'new-token' },
      { key: 'phone_number', value: '+918071234567' },
      { key: 'agent_phone_number', value: '+919811000001' },
    ]);
  });
});
