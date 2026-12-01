import { CAMPAIGN_VARIABLES, WA_VARIABLES, asAccount, assertKnownTokens, destinationFor, fillParams, manualUsers, userNameFor, withFallbacks, withoutTokens } from '../../waCampaign.recipients';

/** What fills a WhatsApp message’s variables, and which number it is given. */

const asha = { profile: { first_name: ' Asha ', last_name: 'Rao', city: 'Pune', state: 'MH' } };

describe('the variables', () => {
  it('are each read off the person', () => {
    expect(WA_VARIABLES.map(({ name, value }) => [name, value(asha)])).toEqual([
      ['first_name', 'Asha'],
      ['last_name', 'Rao'],
      ['full_name', 'Asha Rao'],
      ['city', 'Pune'],
      ['state', 'MH'],
    ]);
    expect(WA_VARIABLES.map(({ value }) => value({}))).toEqual(['', '', '', '', '']);
  });

  it('of a campaign are an account’s, and what only a CRM lead has', () => {
    const studio = asAccount({ first_name: 'Bina', last_name: '', city: 'Pune', state: '', area: ' Baner ', record_name: 'Clay Studio' });
    expect(CAMPAIGN_VARIABLES.map(({ name, value }) => [name, value(studio)])).toEqual([
      ['first_name', 'Bina'],
      ['last_name', ''],
      ['full_name', 'Bina'],
      ['city', 'Pune'],
      ['state', ''],
      ['area', 'Baner'],
      ['record_name', 'Clay Studio'],
    ]);
    expect(CAMPAIGN_VARIABLES.map(({ value }) => value({}))).toEqual(['', '', '', '', '', '', '']);
  });

  it('fill the parameters, and say which one was missing first', () => {
    expect(fillParams(['Hi {{first_name}}', '{{city}}, {{state}}', 'today'], asha)).toEqual({ params: ['Hi Asha', 'Pune, MH', 'today'], missingReason: undefined, fellBack: false });
    expect(fillParams(['{{city}}', '{{state}}'], { profile: {} })).toMatchObject({ missingReason: 'No value for {{city}}' });
    expect(fillParams(['{{nonsense}}'], asha)).toMatchObject({ missingReason: 'No value for {{nonsense}}' });
    expect(fillParams(['  '], asha)).toMatchObject({ missingReason: 'A template parameter came out empty' });
  });

  it('say their fallback where there is nothing, and only there', () => {
    const nobody = { profile: { city: 'Pune' } };
    expect(fillParams(['Hi {{first_name|there}}', '{{city|your city}}'], nobody)).toEqual({ params: ['Hi there', 'Pune'], missingReason: undefined, fellBack: true });
    expect(fillParams(['Hi {{first_name|there}}'], asha)).toEqual({ params: ['Hi Asha'], missingReason: undefined, fellBack: false });
    expect(fillParams(['{{first_name| to you }} in {{area|town}}'], nobody).params).toEqual(['to you in town']);
  });

  it('with a fallback that says nothing have none', () => {
    expect(fillParams(['Hi {{first_name|}}'], {})).toMatchObject({ missingReason: 'No value for {{first_name}}', fellBack: false });
    expect(fillParams(['Hi {{first_name|  }}'], {})).toMatchObject({ missingReason: 'No value for {{first_name}}' });
    // One has a fallback and the next has not: the message is still not whole.
    expect(fillParams(['{{first_name|there}} {{last_name}}'], {})).toMatchObject({ missingReason: 'No value for {{last_name}}', fellBack: true });
  });

  it('that nobody has are refused when the campaign is written', () => {
    expect(() => assertKnownTokens(['{{first_name}}', '{{area|here}}', 'plain'])).not.toThrow();
    expect(() => assertKnownTokens(['{{frist_name}}'])).toThrow('Unknown variable {{frist_name}}');
    expect(() => assertKnownTokens(['{{frist_name|there}}'])).toThrow('Unknown variable {{frist_name}}');
  });

  it('are told from the braces round nothing that is one', () => {
    expect(['Hi {{first_name}}', 'Hi {{first_name|there}}!', 'Hi {{ first_name }}', 'Hi {{first_name|a|b}}', 'Hi {{first_name|{{city}}}}'].map(withoutTokens)).toEqual([
      'Hi ',
      'Hi !',
      'Hi {{ first_name }}',
      'Hi {{first_name|a|b}}',
      'Hi {{first_name|}}',
    ]);
  });

  it('read as their fallbacks say, as far as they have one', () => {
    expect(withFallbacks('{{city|https://duncit.com/a}} and {{first_name}} {{area|}}')).toBe('https://duncit.com/a and {{first_name}} {{area|}}');
  });
});

describe('the number', () => {
  const on = (extension: string, number: string, over = {}) => destinationFor({ auth: { phone: { extension, number } }, ...over });
  it.each([
    ['+91', '9876500001', '919876500001'],
    ['+91', '09876500001', '919876500001'],
    ['+91', '919876500001', '919876500001'],
    ['', '919876500001', '919876500001'],
    ['', '9876500001', ''],
    ['+91', '', ''],
    ['+1', '12', ''],
    ['+91', '1234567890123456', ''],
  ])('%p %p is %p', (extension, number, destination) => {
    expect(on(extension, number)).toBe(destination);
  });

  it('given for WhatsApp comes before the one they sign in with', () => {
    expect(on('+91', '9876500001', { communication: { whatsapp: { extension: '+65', number: '91234567' } } })).toBe('6591234567');
    expect(on('+91', '9876500001', { communication: { whatsapp: { extension: '+65', number: '' } } })).toBe('919876500001');
    expect(destinationFor({})).toBe('');
  });

  it('goes out under the person’s name', () => {
    expect(userNameFor(asha)).toBe('Asha Rao');
    expect(userNameFor({ profile: { first_name: 'Bo' } })).toBe('Bo');
    expect(userNameFor({})).toBe('');
  });
});

describe('numbers typed in', () => {
  it('are people with a name and a number of their own', () => {
    const [ravi] = manualUsers([{ name: 'Ravi Kumar', extension: '91', number: '9876500001' }]);
    expect([userNameFor(ravi), destinationFor(ravi)]).toEqual(['Ravi Kumar', '919876500001']);
    expect(fillParams(['{{first_name}} {{last_name}}'], ravi).params).toEqual(['Ravi Kumar']);
  });
});
