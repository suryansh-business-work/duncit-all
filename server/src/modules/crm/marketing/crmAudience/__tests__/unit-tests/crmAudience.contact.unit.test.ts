import { leadEmail, leadNumber, maskEmail, maskPhone, presence, PRESENCE } from '../../crmAudience.contact';

/** The address and number a lead is listed with, and how little of it is shown. */

describe('leadEmail', () => {
  it('is the first address there is, lower-cased and trimmed', () => {
    expect(
      leadEmail([
        { name: 'No Mail', email: '' },
        { name: '  Asha Rao ', email: '  Asha@Example.COM ' },
        { name: 'Later', email: 'later@example.com' },
      ])
    ).toBe('asha@example.com');
  });

  it('is nothing when no contact has one, or there are no contacts', () => {
    expect(leadEmail([{ name: 'Asha', email: '   ' }, { email: null }])).toBe('');
    expect(leadEmail([null as never])).toBe('');
    expect(leadEmail([])).toBe('');
    expect(leadEmail(null)).toBe('');
    expect(leadEmail(undefined)).toBe('');
  });
});

describe('leadNumber', () => {
  it('prefers any contact’s WhatsApp number over every mobile', () => {
    expect(
      leadNumber([
        { name: 'Asha', mobile_number: '9876500001' },
        { name: 'Bina', whatsapp_number: ' 9876500002 ' },
      ])
    ).toEqual({ number: '9876500002', name: 'Bina' });
  });

  it('falls back to the first mobile', () => {
    expect(
      leadNumber([
        { name: 'Blank', mobile_number: '  ', whatsapp_number: '' },
        { name: 'Asha', mobile_number: ' 98765 00001' },
        { name: 'Bina', mobile_number: '9876500002' },
      ])
    ).toEqual({ number: '98765 00001', name: 'Asha' });
  });

  it('is nothing when no contact can be rung', () => {
    expect(leadNumber([{ name: 'Asha', email: 'a@b.co' }])).toBeNull();
    expect(leadNumber([])).toBeNull();
    expect(leadNumber(null)).toBeNull();
  });
});

describe('maskEmail', () => {
  it.each([
    ['ravi@example.com', 'r***@example.com'],
    ['r@example.com', 'r***@example.com'],
    // Nothing before the @, or no @ at all: there is no safe part to show.
    ['@example.com', '***'],
    ['not-an-address', '***'],
    ['', ''],
  ])('%p becomes %p', (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });
});

describe('maskPhone', () => {
  it.each([
    ['9876543210', '******3210'],
    ['+91 98765-43210', '******3210'],
    ['321', '******321'],
    ['not a number', ''],
    ['', ''],
  ])('%p becomes %p', (number, masked) => {
    expect(maskPhone(number)).toBe(masked);
  });
});

describe('presence', () => {
  it('answers no with the exact opposite of yes, for every channel it knows', () => {
    const channels = Object.keys(PRESENCE);
    expect(channels.sort()).toEqual([
      'has_email',
      'has_facebook',
      'has_instagram',
      'has_linkedin',
      'has_mobile',
      'has_website',
      'has_whatsapp',
      'has_youtube',
    ]);
    for (const key of channels) {
      expect(presence(key, true)).toBe(PRESENCE[key]);
      expect(presence(key, false)).toEqual({ $nor: [PRESENCE[key]] });
    }
  });
});
