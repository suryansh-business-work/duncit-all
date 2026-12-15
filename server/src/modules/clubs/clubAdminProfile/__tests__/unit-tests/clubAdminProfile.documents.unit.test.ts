import { clubAdminDocumentsPatch, redactClubAdminIdentity } from '../../clubAdminProfile.documents';

const bank = { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' };
const refusal = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error as { message: string; extensions: { code: string; field: string } };
  }
  throw new Error('expected a refusal');
};

describe('clubAdminDocumentsPatch', () => {
  it('returns nothing for an input that sends no document', () => {
    expect(clubAdminDocumentsPatch({})).toEqual({});
  });

  it('cleans an Aadhaar and a PAN the way the card prints them', () => {
    expect(clubAdminDocumentsPatch({ aadhar_number: '4991 1866-5246', pan_number: ' abcde 1234f ' })).toEqual({
      aadhar_number: '499118665246',
      pan_number: 'ABCDE1234F',
    });
  });

  it('clears a document sent empty or null', () => {
    expect(clubAdminDocumentsPatch({ aadhar_number: '', pan_number: null, passport_photo_url: null })).toEqual({
      aadhar_number: '',
      pan_number: '',
      passport_photo_url: '',
    });
  });

  it('refuses a malformed Aadhaar or PAN, naming the field', () => {
    expect(refusal(() => clubAdminDocumentsPatch({ aadhar_number: '1234' })).extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'aadhar_number' });
    expect(refusal(() => clubAdminDocumentsPatch({ pan_number: 'NOTAPAN' })).extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'pan_number' });
  });

  it('keeps links, and refuses one over 1000 characters', () => {
    const url = 'https://cdn.duncit.com/a.png';
    expect(clubAdminDocumentsPatch({ aadhar_image_url: url, pan_image_url: url, passport_photo_url: url })).toEqual({
      aadhar_image_url: url,
      pan_image_url: url,
      passport_photo_url: url,
    });
    expect(refusal(() => clubAdminDocumentsPatch({ pan_image_url: `https://x/${'a'.repeat(1000)}` })).extensions.field).toBe('pan_image_url');
  });

  it('validates a bank account, and lets one re-sent unchanged from the record pass', () => {
    const patch = clubAdminDocumentsPatch({ bank_account: bank });
    expect(patch.bank_account).toMatchObject({ payout_method: 'IMPS', account_number: '123456789012' });
    expect(refusal(() => clubAdminDocumentsPatch({ bank_account: { ...bank, ifsc_code: 'BAD' } })).extensions.code).toBe('BAD_USER_INPUT');
    expect(clubAdminDocumentsPatch({ bank_account: bank }, bank).bank_account).toBeDefined();
  });
});

describe('clubAdminDocumentsPatch ID documents', () => {
  it('stores the switched-on documents cleaned, and an empty list switches them all off', () => {
    expect(clubAdminDocumentsPatch({ id_documents: [{ kind: 'PASSPORT', number: 'k1234567', image_url: 'https://i/p.jpg' }] })).toEqual({
      id_documents: [{ kind: 'PASSPORT', number: 'K1234567', image_url: 'https://i/p.jpg' }],
    });
    expect(clubAdminDocumentsPatch({ id_documents: [] })).toEqual({ id_documents: [] });
  });

  it('leaves the stored documents alone when the list is left out or null', () => {
    expect(clubAdminDocumentsPatch({ id_documents: null })).toEqual({});
  });

  it('refuses a number of the wrong shape', () => {
    expect(refusal(() => clubAdminDocumentsPatch({ id_documents: [{ kind: 'VOTER_ID', number: '123' }] })).message).toBe(
      'Voter ID number is not valid',
    );
  });
});

describe('redactClubAdminIdentity', () => {
  it('blanks the documents and the account, and keeps everything else', () => {
    const row = {
      id: 'x',
      full_name: 'Asha',
      aadhar_number: '499118665246',
      pan_number: 'ABCDE1234F',
      aadhar_image_url: 'u',
      pan_image_url: 'u',
      passport_photo_url: 'u',
      id_documents: [{ kind: 'VOTER_ID', number: 'ABC1234567', image_url: 'u' }],
      bank_account: bank,
    };
    expect(redactClubAdminIdentity(row)).toEqual({
      id: 'x',
      full_name: 'Asha',
      aadhar_number: '',
      pan_number: '',
      aadhar_image_url: '',
      pan_image_url: '',
      passport_photo_url: '',
      id_documents: [],
      bank_account: { payout_method: null, account_holder_name: '', account_number: '', ifsc_code: '', upi_id: '' },
    });
  });
});
