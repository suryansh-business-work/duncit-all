/**
 * The Aadhaar, PAN and bank rules every surface shares. The server applies the
 * same rules again, so these guard the round trip a person would otherwise
 * wait on: a wrong field must be named here, before anything is sent.
 */
import { describe, expect, it } from 'vitest';

import {
  BANK_METHOD_LABEL_KEYS,
  BANK_METHODS,
  bankSummary,
  bankValuesFrom,
  blankDocumentNumberValues,
  blankOtpValues,
  buildBankInput,
  DOCUMENT_NUMBER_CONFIG,
  documentNumberCopy,
  makeBankSchema,
  makeDocumentNumberSchema,
  makeOtpSchema,
  normalizePan,
  verificationOnFile,
  type BankValues,
} from '../src';

const t = (key: string) => `t:${key}`;

const bank = (over: Partial<BankValues> = {}): BankValues => ({
  payout_method: 'UPI',
  account_holder_name: 'Asha Rao',
  account_number: '',
  ifsc_code: '',
  upi_id: 'asha@okhdfc',
  ...over,
});

/** The message on one field, or undefined when that field passed. */
function messageOn(values: BankValues, field: keyof BankValues): string | undefined {
  const result = makeBankSchema(t).safeParse(values);
  if (result.success) return undefined;
  return result.error.issues.find((i) => i.path[0] === field)?.message;
}

describe('bank methods', () => {
  it('offers the three ways a withdrawal can be paid, each with a label', () => {
    expect([...BANK_METHODS]).toEqual(['UPI', 'IMPS', 'NEFT']);
    for (const method of BANK_METHODS) expect(BANK_METHOD_LABEL_KEYS[method]).toMatch(/^verification\./);
  });
});

describe('makeBankSchema', () => {
  it('accepts a UPI ID with the holder name and ignores the bank fields', () => {
    expect(makeBankSchema(t).safeParse(bank()).success).toBe(true);
  });

  it('asks for the UPI ID when UPI is chosen and it is empty', () => {
    expect(messageOn(bank({ upi_id: '' }), 'upi_id')).toBe('t:verification.upiRequired');
  });

  it('refuses a UPI ID without a proper handle', () => {
    expect(messageOn(bank({ upi_id: 'asha@x' }), 'upi_id')).toBe('t:verification.upiInvalid');
  });

  it('requires the holder name for UPI too, since it is compared with the bank', () => {
    expect(messageOn(bank({ account_holder_name: '  ' }), 'account_holder_name')).toBe('t:verification.holderRequired');
  });

  it('accepts a bank transfer with account number and IFSC in any case', () => {
    const values = bank({ payout_method: 'IMPS', upi_id: '', account_number: '123456789012', ifsc_code: 'hdfc0001234' });
    expect(makeBankSchema(t).safeParse(values).success).toBe(true);
  });

  it('asks for both bank fields when a transfer is chosen and they are empty', () => {
    const values = bank({ payout_method: 'NEFT', upi_id: '' });
    expect(messageOn(values, 'account_number')).toBe('t:verification.accountNumberRequired');
    expect(messageOn(values, 'ifsc_code')).toBe('t:verification.ifscRequired');
  });

  it('names a malformed account number and IFSC separately', () => {
    const values = bank({ payout_method: 'IMPS', account_number: '12ab', ifsc_code: 'HDFC1234' });
    expect(messageOn(values, 'account_number')).toBe('t:verification.accountNumberInvalid');
    expect(messageOn(values, 'ifsc_code')).toBe('t:verification.ifscInvalid');
  });

  it('does not ask for a UPI ID when a bank transfer is chosen', () => {
    const values = bank({ payout_method: 'IMPS', upi_id: '', account_number: '12ab', ifsc_code: '' });
    expect(messageOn(values, 'upi_id')).toBeUndefined();
  });
});

describe('bankValuesFrom', () => {
  it('starts on UPI with blank fields when nothing is on file', () => {
    expect(bankValuesFrom({ bank: null })).toEqual({
      payout_method: 'UPI',
      account_holder_name: '',
      account_number: '',
      ifsc_code: '',
      upi_id: '',
    });
  });

  it('seeds the account on file but never the masked account number', () => {
    const values = bankValuesFrom({
      bank: {
        payout_method: 'NEFT',
        account_holder_name: 'Asha Rao',
        account_number: '••••9012',
        ifsc_code: 'HDFC0001234',
        upi_id: '',
      },
    });
    expect(values).toEqual({
      payout_method: 'NEFT',
      account_holder_name: 'Asha Rao',
      account_number: '',
      ifsc_code: 'HDFC0001234',
      upi_id: '',
    });
  });
});

describe('buildBankInput', () => {
  it('sends only the UPI half for UPI, trimmed', () => {
    expect(buildBankInput(bank({ account_holder_name: ' Asha Rao ', upi_id: ' asha@okhdfc ', account_number: '99' }))).toEqual({
      payout_method: 'UPI',
      account_holder_name: 'Asha Rao',
      upi_id: 'asha@okhdfc',
    });
  });

  it('sends only the bank half for a transfer, with the IFSC upper-cased', () => {
    const input = buildBankInput(bank({ payout_method: 'IMPS', account_number: ' 123456789012 ', ifsc_code: ' hdfc0001234 ' }));
    expect(input).toEqual({
      payout_method: 'IMPS',
      account_holder_name: 'Asha Rao',
      account_number: '123456789012',
      ifsc_code: 'HDFC0001234',
    });
  });
});

describe('bankSummary', () => {
  it('is empty when no account is on file', () => {
    expect(bankSummary({ bank: null })).toBe('');
  });

  it('names the UPI ID for a UPI account', () => {
    expect(
      bankSummary({ bank: { payout_method: 'UPI', account_holder_name: 'A', account_number: '', ifsc_code: '', upi_id: 'a1@okhdfc' } }),
    ).toBe('UPI · a1@okhdfc');
  });

  it('names the masked number and IFSC for a bank account, skipping what is missing', () => {
    expect(
      bankSummary({
        bank: { payout_method: 'IMPS', account_holder_name: 'A', account_number: '••••9012', ifsc_code: 'HDFC0001234', upi_id: '' },
      }),
    ).toBe('IMPS · ••••9012 · HDFC0001234');
    expect(
      bankSummary({ bank: { payout_method: 'NEFT', account_holder_name: 'A', account_number: '••••9012', ifsc_code: '', upi_id: '' } }),
    ).toBe('NEFT · ••••9012');
  });
});

describe('the Aadhaar form', () => {
  const config = DOCUMENT_NUMBER_CONFIG.AADHAAR;
  const parse = (value: string) => makeDocumentNumberSchema(config, t).safeParse({ value });

  it('starts blank', () => {
    expect(blankDocumentNumberValues).toEqual({ value: '' });
  });

  it('accepts a valid number typed with spaces', () => {
    expect(parse('4991 1866 5246').success).toBe(true);
  });

  it('asks for the number when it is empty', () => {
    const result = parse('   ');
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('t:verification.aadhaarRequired');
  });

  it('refuses a number whose checksum is wrong', () => {
    expect(parse('2341 2341 2345').error?.issues[0]?.message).toBe('t:verification.aadhaarInvalid');
  });

  it('sends the digits only and shows just the last four once on file', () => {
    expect(config.toInput('4991 1866 5246')).toBe('499118665246');
    expect(config.onFile({ aadhaar_last4: '5246' })).toBe('XXXX XXXX 5246');
    expect(config.onFile({ aadhaar_last4: null })).toBe('');
    expect(config.field).toBe('aadhaar_number');
  });
});

describe('the PAN form', () => {
  const config = DOCUMENT_NUMBER_CONFIG.PAN;
  const parse = (value: string) => makeDocumentNumberSchema(config, t).safeParse({ value });

  it('accepts a PAN in lower case or with spaces', () => {
    expect(parse('abcde 1234f').success).toBe(true);
  });

  it('asks for the PAN when it is empty and refuses a wrong shape', () => {
    expect(parse('').error?.issues[0]?.message).toBe('t:verification.panRequired');
    expect(parse('ABCD1234FF').error?.issues[0]?.message).toBe('t:verification.panInvalid');
  });

  it('sends it upper-cased without spaces and shows the masked PAN on file', () => {
    expect(normalizePan('ab cde1234f')).toBe('ABCDE1234F');
    expect(config.toInput('abcde1234f')).toBe('ABCDE1234F');
    expect(config.onFile({ pan_number: '••••••234F' })).toBe('••••••234F');
    expect(config.onFile({})).toBe('');
    expect(config.field).toBe('pan_number');
  });
});

describe('makeOtpSchema', () => {
  const schema = makeOtpSchema(t);
  const firstError = (otp: string) => schema.safeParse({ otp }).error?.issues[0]?.message;

  it('starts blank', () => {
    expect(blankOtpValues).toEqual({ otp: '' });
  });

  it('takes six digits, with stray spaces around them', () => {
    expect(schema.safeParse({ otp: '123456' }).success).toBe(true);
    expect(schema.safeParse({ otp: ' 123456 ' }).success).toBe(true);
  });

  it('asks for the OTP when it is blank', () => {
    expect(firstError('  ')).toBe('t:verification.otpRequired');
  });

  it('names a short, long or lettered OTP', () => {
    expect(firstError('12345')).toBe('t:verification.otpInvalid');
    expect(firstError('1234567')).toBe('t:verification.otpInvalid');
    expect(firstError('12a456')).toBe('t:verification.otpInvalid');
  });
});

describe('documentNumberCopy', () => {
  it('makes the PAN card optional and the button verify at once under a vendor check', () => {
    expect(documentNumberCopy('PAN', true)).toEqual({
      cardRequired: false,
      noteKey: 'verification.panAutoNote',
      submitKey: 'verification.verifyPan',
    });
  });

  it('keeps the PAN card required and sends it to review without one', () => {
    expect(documentNumberCopy('PAN', false)).toEqual({
      cardRequired: true,
      noteKey: DOCUMENT_NUMBER_CONFIG.PAN.noteKey,
      submitKey: 'verification.submitForReview',
    });
  });

  it('never drops the Aadhaar card on the PAN switch — Aadhaar has its own OTP card', () => {
    expect(documentNumberCopy('AADHAAR', true).cardRequired).toBe(true);
    expect(documentNumberCopy('AADHAAR', true).noteKey).toBe(DOCUMENT_NUMBER_CONFIG.AADHAAR.noteKey);
  });
});

describe('verificationOnFile', () => {
  const base = { aadhaar_last4: null, pan_number: null, bank: null, contact_number: null };

  it('prints the masked Aadhaar, the masked PAN and the account on file', () => {
    expect(verificationOnFile({ ...base, type: 'AADHAAR', aadhaar_last4: '5246' })).toEqual({
      labelKey: 'verification.aadhaarOnFile',
      value: 'XXXX XXXX 5246',
    });
    expect(verificationOnFile({ ...base, type: 'PAN', pan_number: '••••••234F' })).toEqual({
      labelKey: 'verification.panOnFile',
      value: '••••••234F',
    });
    expect(
      verificationOnFile({
        ...base,
        type: 'BANK_ACCOUNT',
        bank: { payout_method: 'UPI', account_holder_name: 'Asha Rao', account_number: '', ifsc_code: '', upi_id: 'asha@okhdfc' },
      }),
    ).toEqual({ labelKey: 'verification.bankOnFile', value: 'UPI · asha@okhdfc' });
  });

  it('prints the phone and WhatsApp number on file, and nothing for an account without one', () => {
    expect(verificationOnFile({ ...base, type: 'PHONE', contact_number: '+91 ••••••3210' })).toEqual({
      labelKey: 'verification.numberOnFile',
      value: '+91 ••••••3210',
    });
    expect(verificationOnFile({ ...base, type: 'WHATSAPP', contact_number: '+971 •••••4567' })?.value).toBe('+971 •••••4567');
    expect(verificationOnFile({ ...base, type: 'WHATSAPP' })).toBeNull();
  });

  it('prints nothing when nothing is on file, or for a type with no number', () => {
    expect(verificationOnFile({ ...base, type: 'AADHAAR' })).toBeNull();
    expect(verificationOnFile({ ...base, type: 'BANK_ACCOUNT' })).toBeNull();
    expect(verificationOnFile({ ...base, type: 'IDENTITY' })).toBeNull();
  });
});
