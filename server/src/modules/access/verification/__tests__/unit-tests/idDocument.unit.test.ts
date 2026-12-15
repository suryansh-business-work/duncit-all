import { ID_DOCUMENT_KINDS, toIdDocumentsPub, validatedIdDocuments } from '../../idDocument';

const refusal = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error as { message: string; extensions: { code: string; field: string } };
  }
  throw new Error('expected a refusal');
};

describe('validatedIdDocuments', () => {
  it('cleans each number the way it is printed and keeps the scan link', () => {
    expect(
      validatedIdDocuments([
        { kind: 'DRIVING_LICENCE', number: 'mh-02 2008 0012345', image_url: ' https://i/dl.jpg ' },
        { kind: 'VOTER_ID', number: 'abc1234567' },
        { kind: 'PASSPORT', number: 'K1234567', image_url: null },
        { kind: 'ELECTRICITY_BILL', number: '0123/456-789', image_url: 'https://i/bill.jpg' },
      ]),
    ).toEqual([
      { kind: 'DRIVING_LICENCE', number: 'MH0220080012345', image_url: 'https://i/dl.jpg' },
      { kind: 'VOTER_ID', number: 'ABC1234567', image_url: '' },
      { kind: 'PASSPORT', number: 'K1234567', image_url: '' },
      { kind: 'ELECTRICITY_BILL', number: '0123456789', image_url: 'https://i/bill.jpg' },
    ]);
  });

  it('accepts an empty list, which switches every document off', () => {
    expect(validatedIdDocuments([])).toEqual([]);
  });

  it('refuses an unknown kind', () => {
    expect(refusal(() => validatedIdDocuments([{ kind: 'RATION_CARD', number: '123456' }]))).toMatchObject({
      message: 'Unknown ID document: RATION_CARD',
      extensions: { code: 'BAD_USER_INPUT', field: 'id_documents' },
    });
  });

  it('refuses the same kind twice', () => {
    const twice = [
      { kind: 'VOTER_ID', number: 'ABC1234567' },
      { kind: 'VOTER_ID', number: 'XYZ7654321' },
    ];
    expect(refusal(() => validatedIdDocuments(twice)).message).toBe('Voter ID is listed twice');
  });

  it('refuses a switched-on document with no number', () => {
    expect(refusal(() => validatedIdDocuments([{ kind: 'PASSPORT', number: ' - ' }])).message).toBe('Passport number is required');
    expect(refusal(() => validatedIdDocuments([{ kind: 'PASSPORT', number: null }])).message).toBe('Passport number is required');
  });

  it.each([
    ['DRIVING_LICENCE', 'MH021808001234', 'Driving licence number is not valid'],
    ['VOTER_ID', 'AB12345678', 'Voter ID number is not valid'],
    ['PASSPORT', 'Q1234567', 'Passport number is not valid'],
    ['ELECTRICITY_BILL', '12345', 'Electricity bill consumer number is not valid'],
  ])('refuses a %s number of the wrong shape', (kind, number, message) => {
    expect(refusal(() => validatedIdDocuments([{ kind, number }])).message).toBe(message);
  });

  it('refuses a scan link over 1000 characters', () => {
    const long = `https://i/${'a'.repeat(1000)}`;
    expect(refusal(() => validatedIdDocuments([{ kind: 'VOTER_ID', number: 'ABC1234567', image_url: long }])).message).toBe(
      'Voter ID image link must be 1000 characters or fewer',
    );
  });

  it('knows exactly the four documents the Onboarding form offers', () => {
    expect(ID_DOCUMENT_KINDS).toEqual(['DRIVING_LICENCE', 'VOTER_ID', 'PASSPORT', 'ELECTRICITY_BILL']);
  });
});

describe('toIdDocumentsPub', () => {
  it('answers an empty list for a record saved before the field existed', () => {
    expect(toIdDocumentsPub(undefined)).toEqual([]);
    expect(toIdDocumentsPub(null)).toEqual([]);
  });

  it('returns plain entries with blanks for missing values', () => {
    const stored = [{ kind: 'PASSPORT', number: null, image_url: undefined, extra: 1 }] as never;
    expect(toIdDocumentsPub(stored)).toEqual([{ kind: 'PASSPORT', number: '', image_url: '' }]);
  });
});
