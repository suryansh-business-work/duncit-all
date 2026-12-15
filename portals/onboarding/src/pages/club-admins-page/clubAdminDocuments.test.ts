import { describe, expect, it } from 'vitest';
import { documentsInput, documentsOf, validateDocuments, type ClubAdminDocuments } from './clubAdminDocuments';
import type { ClubAdminRow } from './queries';

const row = (patch: Partial<ClubAdminRow> = {}): ClubAdminRow => ({
  id: 'ca1',
  user_id: 'u1',
  full_name: 'Asha',
  email: 'a@example.com',
  phone: '',
  assigned_clubs: [],
  status: 'DRAFT',
  is_active: true,
  ...patch,
});

const blank = (): ClubAdminDocuments => documentsOf(row());
const withBank = (patch: Partial<ClubAdminDocuments['bank_account']>): ClubAdminDocuments => ({
  ...blank(),
  bank_account: { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '', ...patch },
});

describe('documentsOf', () => {
  it('reads a record with nothing collected as empty values', () => {
    expect(blank()).toEqual({
      aadhar_number: '',
      pan_number: '',
      aadhar_image_url: '',
      pan_image_url: '',
      passport_photo_url: '',
      id_documents: [],
      bank_account: { payout_method: '', account_holder_name: '', account_number: '', ifsc_code: '', upi_id: '' },
    });
  });

  it('carries the documents and normalises the account', () => {
    const docs = documentsOf(
      row({
        aadhar_number: '499118665246',
        pan_number: 'ABCDE1234F',
        aadhar_image_url: 'a',
        pan_image_url: 'p',
        passport_photo_url: 's',
        bank_account: { payout_method: 'imps', account_holder_name: ' Asha ', account_number: '123456789012', ifsc_code: 'hdfc0001234', upi_id: '' },
      }),
    );
    expect(docs).toMatchObject({ aadhar_number: '499118665246', passport_photo_url: 's' });
    expect(docs.bank_account).toEqual({ payout_method: 'IMPS', account_holder_name: 'Asha', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' });
  });

  it('reads a method the server answered null as none', () => {
    const docs = documentsOf(row({ bank_account: { payout_method: null, account_holder_name: '', account_number: '', ifsc_code: '', upi_id: '' } }));
    expect(docs.bank_account.payout_method).toBe('');
  });
});

describe('validateDocuments', () => {
  it('accepts a record with nothing filled in', () => {
    expect(validateDocuments(blank())).toEqual({});
  });

  it('accepts an Aadhaar as printed on the card, and a lower-case PAN', () => {
    expect(validateDocuments({ ...blank(), aadhar_number: '4991 1866-5246', pan_number: 'abcde1234f' })).toEqual({});
  });

  it('flags a malformed Aadhaar or PAN', () => {
    expect(validateDocuments({ ...blank(), aadhar_number: '1234', pan_number: 'NOPE' })).toEqual({ aadhar_number: true, pan_number: true });
  });

  it('holds a started bank account to the payout rules, and says why', () => {
    expect(validateDocuments(withBank({})).bank_account).toBeUndefined();
    expect(validateDocuments(withBank({ ifsc_code: 'BAD' })).bank_account).toBe('IFSC must use format ABCD0123456');
    expect(validateDocuments(withBank({ payout_method: '' as never })).bank_account).toBeTruthy();
  });

  it('falls back to an empty message when the schema gives none', () => {
    expect(validateDocuments(withBank({ account_holder_name: 'A' })).bank_account).toBe('Account holder name must be at least 2 characters');
  });
});

describe('ID documents', () => {
  it('reads the stored documents and sends them back cleaned', () => {
    const docs = documentsOf(row({ id_documents: [{ kind: 'VOTER_ID', number: 'abc 1234567', image_url: 'https://i/v.jpg' }] }));
    expect(docs.id_documents).toEqual([{ kind: 'VOTER_ID', number: 'abc 1234567', image_url: 'https://i/v.jpg' }]);
    expect(documentsInput(docs).id_documents).toEqual([{ kind: 'VOTER_ID', number: 'ABC1234567', image_url: 'https://i/v.jpg' }]);
  });

  it('flags each switched-on document whose number is missing or the wrong shape, and nothing else', () => {
    const docs = {
      ...blank(),
      id_documents: [
        { kind: 'PASSPORT' as const, number: '', image_url: '' },
        { kind: 'VOTER_ID' as const, number: '12', image_url: '' },
        { kind: 'DRIVING_LICENCE' as const, number: 'MH02 2008 0012345', image_url: '' },
      ],
    };
    expect(validateDocuments(docs)).toEqual({ id_documents: { PASSPORT: 'required', VOTER_ID: 'invalid' } });
  });
});

describe('documentsInput', () => {
  it('trims and upper-cases the numbers and sends a started account', () => {
    const input = documentsInput({ ...withBank({}), aadhar_number: ' 499118665246 ', pan_number: ' abcde1234f ' });
    expect(input).toMatchObject({ aadhar_number: '499118665246', pan_number: 'ABCDE1234F', bank_account: { payout_method: 'IMPS' } });
  });

  it('leaves a blank account out, so saving the details never overwrites one', () => {
    expect('bank_account' in documentsInput(blank())).toBe(false);
  });
});
