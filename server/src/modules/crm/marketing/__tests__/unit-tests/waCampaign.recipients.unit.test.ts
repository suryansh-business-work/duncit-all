import { WA_VARIABLES, assertKnownTokens, destinationFor, fillParams, manualUsers, userNameFor } from '../../waCampaign.recipients';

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

  it('fill the parameters, and say which one was missing first', () => {
    expect(fillParams(['Hi {{first_name}}', '{{city}}, {{state}}', 'today'], asha)).toEqual({ params: ['Hi Asha', 'Pune, MH', 'today'], missingReason: undefined });
    expect(fillParams(['{{city}}', '{{state}}'], { profile: {} })).toMatchObject({ missingReason: 'No value for {{city}}' });
    expect(fillParams(['{{nonsense}}'], asha)).toMatchObject({ missingReason: 'No value for {{nonsense}}' });
    expect(fillParams(['  '], asha)).toMatchObject({ missingReason: 'A template parameter came out empty' });
  });

  it('that nobody has are refused when the campaign is written', () => {
    expect(() => assertKnownTokens(['{{first_name}}', 'plain'])).not.toThrow();
    expect(() => assertKnownTokens(['{{frist_name}}'])).toThrow('Unknown variable {{frist_name}}');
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
