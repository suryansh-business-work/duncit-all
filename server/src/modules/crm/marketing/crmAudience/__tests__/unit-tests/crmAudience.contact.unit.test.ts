import { leadEmail, leadNumber, maskEmail, maskPhone, presence, PRESENCE } from '../../crmAudience.contact';

/** Whose address and number a lead is written to on, and how little of it is shown. */

describe('leadEmail', () => {
  it('is the first contact’s address, lower-cased and trimmed, with that contact’s name', () => {
    expect(
      leadEmail([
        { name: 'No Mail', email: '' },
        { name: '  Asha Rao ', email: '  Asha@Example.COM ' },
        { name: 'Later', email: 'later@example.com' },
      ])
    ).toEqual({ email: 'asha@example.com', name: 'Asha Rao' });
  });

  it('is nothing when no contact has one, or there are no contacts', () => {
    expect(leadEmail([{ name: 'Asha', email: '   ' }, { email: null }])).toBeNull();
    expect(leadEmail([])).toBeNull();
    expect(leadEmail(null)).toBeNull();
    expect(leadEmail(undefined)).toBeNull();
  });

  it('has no name when the contact has none', () => {
    expect(leadEmail([{ email: 'a@b.co' }])).toEqual({ email: 'a@b.co', name: '' });
  });

  it('passes over an address that is not usable, asking about it lower-cased', () => {
    const contacts = [{ name: 'Dead', email: 'Dead@x.com' }, { name: 'Live', email: 'live@x.com' }];
    const asked: string[] = [];
    const usable = (email: string) => {
      asked.push(email);
      return email !== 'dead@x.com';
    };
    expect(leadEmail(contacts, usable)).toEqual({ email: 'live@x.com', name: 'Live' });
    expect(asked).toEqual(['dead@x.com', 'live@x.com']);
    expect(leadEmail(contacts, () => false)).toBeNull();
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
