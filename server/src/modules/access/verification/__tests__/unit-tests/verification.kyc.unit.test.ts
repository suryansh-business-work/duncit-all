import { aadhaarLast4, bankVerificationInput, cleanPan, destinationLast4, maskTail } from '../../verification.kyc';

const fieldOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as { extensions?: { code?: string; field?: string } }).extensions;
  }
  throw new Error('expected a refusal');
};

describe('aadhaarLast4', () => {
  it('keeps only the last four digits of a valid number, typed with or without groups', () => {
    expect(aadhaarLast4('499118665246')).toBe('5246');
    expect(aadhaarLast4('4991 1866 5246')).toBe('5246');
    expect(aadhaarLast4('4991-1866-5246')).toBe('5246');
  });

  it('refuses a mistyped digit (bad checksum), a number starting 0/1 and the wrong length', () => {
    for (const bad of ['499118665245', '123412341234', '49911866524', '', 'abcd1866524x']) {
      expect(fieldOf(() => aadhaarLast4(bad))).toEqual({ code: 'BAD_USER_INPUT', field: 'aadhaar_number' });
    }
  });
});

describe('cleanPan', () => {
  it('upper-cases and strips spaces', () => {
    expect(cleanPan(' abcde 1234f ')).toBe('ABCDE1234F');
  });

  it('refuses the wrong shape', () => {
    for (const bad of ['ABCD12345F', 'ABCDE1234', '', '1BCDE1234F']) {
      expect(fieldOf(() => cleanPan(bad))).toEqual({ code: 'BAD_USER_INPUT', field: 'pan_number' });
    }
  });
});

describe('maskTail', () => {
  it('hides everything but the last four', () => {
    expect(maskTail('ABCDE1234F')).toBe('••••••234F');
    expect(maskTail('123456789012', 4)).toBe('••••••••9012');
  });

  it('leaves short values and blanks alone', () => {
    expect(maskTail('1234')).toBe('1234');
    expect(maskTail('')).toBeNull();
    expect(maskTail(null)).toBeNull();
    expect(maskTail(undefined)).toBeNull();
  });
});

describe('bankVerificationInput', () => {
  it('keeps only the UPI half for UPI', () => {
    expect(
      bankVerificationInput({ payout_method: 'upi', account_holder_name: ' Asha Rao ', upi_id: 'asha@okhdfc', account_number: '123456789' })
    ).toEqual({ payout_method: 'UPI', account_holder_name: 'Asha Rao', account_number: '', ifsc_code: '', upi_id: 'asha@okhdfc' });
  });

  it('keeps only the account half for IMPS and NEFT, IFSC upper-cased', () => {
    expect(
      bankVerificationInput({
        payout_method: 'NEFT',
        account_holder_name: 'Asha Rao',
        account_number: '123456789012',
        ifsc_code: 'hdfc0001234',
        upi_id: 'asha@okhdfc',
      })
    ).toEqual({ payout_method: 'NEFT', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' });
  });

  it('names the missing field', () => {
    expect(fieldOf(() => bankVerificationInput({ account_holder_name: 'A' }))).toEqual({ code: 'BAD_USER_INPUT', field: 'payout_method' });
    expect(fieldOf(() => bankVerificationInput({ payout_method: 'UPI', upi_id: 'asha@okhdfc' }))).toEqual({
      code: 'BAD_USER_INPUT',
      field: 'account_holder_name',
    });
    expect(fieldOf(() => bankVerificationInput({ payout_method: 'UPI', account_holder_name: 'A' }))).toEqual({
      code: 'BAD_USER_INPUT',
      field: 'upi_id',
    });
    expect(fieldOf(() => bankVerificationInput({ payout_method: 'IMPS', account_holder_name: 'A', ifsc_code: 'HDFC0001234' }))).toEqual({
      code: 'BAD_USER_INPUT',
      field: 'account_number',
    });
    expect(fieldOf(() => bankVerificationInput({ payout_method: 'IMPS', account_holder_name: 'A', account_number: '123456789' }))).toEqual({
      code: 'BAD_USER_INPUT',
      field: 'ifsc_code',
    });
  });

  it('applies the payout-form formats (bad IFSC, unknown method)', () => {
    expect(() =>
      bankVerificationInput({ payout_method: 'IMPS', account_holder_name: 'A', account_number: '123456789', ifsc_code: 'BAD' })
    ).toThrow('IFSC must be 11 characters');
    expect(() => bankVerificationInput({ payout_method: 'CHEQUE', account_holder_name: 'A' })).toThrow('Payout method must be one of');
  });
});

describe('destinationLast4', () => {
  it('is the account number tail for a bank and the handle tail for UPI', () => {
    expect(destinationLast4({ payout_method: 'IMPS', account_holder_name: '', account_number: '123456789012', ifsc_code: '', upi_id: '' })).toBe(
      '9012'
    );
    expect(destinationLast4({ payout_method: 'UPI', account_holder_name: '', account_number: '', ifsc_code: '', upi_id: 'ashar@okhdfc' })).toBe(
      'shar'
    );
  });

  it('is empty when there is no account, or the chosen half is missing', () => {
    expect(destinationLast4(null)).toBe('');
    expect(destinationLast4(undefined)).toBe('');
    expect(destinationLast4({ payout_method: 'UPI' })).toBe('');
    expect(destinationLast4({ payout_method: 'NEFT', account_number: null })).toBe('');
  });
});
