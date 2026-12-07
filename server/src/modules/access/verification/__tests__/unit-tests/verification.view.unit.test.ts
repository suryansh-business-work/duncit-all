import { detailsOf, toPub } from '../../verification.view';

const bankDoc = {
  status: 'APPROVED' as const,
  bank: { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' },
  bank_check: {
    state: 'MATCHED',
    registered_name: 'ASHA RAO',
    failure_reason: '',
    checked_at: new Date('2026-12-06T10:00:00Z'),
  },
};

describe('toPub', () => {
  it('shows a NOT_SUBMITTED row with every field empty when there is no document', () => {
    expect(toPub('PAN', null)).toMatchObject({
      type: 'PAN',
      status: 'NOT_SUBMITTED',
      pan_number: null,
      aadhaar_last4: null,
      bank: null,
      bank_check: null,
    });
  });

  it('masks the PAN and account number for the person, and reveals them for staff', () => {
    const pan = { status: 'PENDING' as const, pan_number: 'ABCDE1234F' };
    expect(toPub('PAN', pan).pan_number).toBe('••••••234F');
    expect(toPub('PAN', pan, { reveal: true }).pan_number).toBe('ABCDE1234F');

    expect(toPub('BANK_ACCOUNT', bankDoc as never).bank?.account_number).toBe('••••••••9012');
    expect(toPub('BANK_ACCOUNT', bankDoc as never, { reveal: true }).bank?.account_number).toBe('123456789012');
  });

  it('carries the bank check, with blanks as null and the date as ISO', () => {
    expect(toPub('BANK_ACCOUNT', bankDoc as never).bank_check).toEqual({
      state: 'MATCHED',
      registered_name: 'ASHA RAO',
      failure_reason: null,
      checked_at: '2026-12-06T10:00:00.000Z',
    });
  });
});

describe('detailsOf', () => {
  it('describes each type in one line', () => {
    expect(detailsOf(toPub('AADHAAR', { status: 'PENDING', aadhaar_last4: '5246' } as never))).toBe('XXXX XXXX 5246');
    expect(detailsOf(toPub('PAN', { status: 'PENDING', pan_number: 'ABCDE1234F' } as never, { reveal: true }))).toBe('ABCDE1234F');
    expect(detailsOf(toPub('BANK_ACCOUNT', bankDoc as never, { reveal: true }))).toBe('IMPS · Asha Rao · 123456789012 · HDFC0001234');
    const upi = { ...bankDoc, bank: { ...bankDoc.bank, payout_method: 'UPI', account_number: '', ifsc_code: '', upi_id: 'asha@okhdfc' } };
    expect(detailsOf(toPub('BANK_ACCOUNT', upi as never))).toBe('UPI · Asha Rao · asha@okhdfc');
    expect(detailsOf(toPub('IDENTITY', { status: 'PENDING', document_url: 'https://cdn/id.png' } as never))).toBe('https://cdn/id.png');
    expect(
      detailsOf(toPub('ADDRESS', { status: 'PENDING', address: { line1: '1 MG Road', city: 'Delhi', state: 'DL', pincode: '110001' } } as never))
    ).toBe('1 MG Road, Delhi DL 110001');
  });

  it('is empty when nothing was submitted', () => {
    for (const type of ['AADHAAR', 'PAN', 'BANK_ACCOUNT', 'ADDRESS', 'IDENTITY', 'PHONE', 'WHATSAPP'] as const) {
      expect(detailsOf(toPub(type, null))).toBe('');
    }
  });
});

describe('partial rows', () => {
  it('turns every missing address field into null', () => {
    expect(toPub('ADDRESS', { status: 'PENDING', address: {} } as never).address).toEqual({
      line1: null,
      line2: null,
      city: null,
      state: null,
      pincode: null,
      country: null,
    });
  });

  it('turns every missing bank field into an empty string', () => {
    expect(toPub('BANK_ACCOUNT', { status: 'PENDING', bank: { payout_method: 'UPI' } } as never).bank).toEqual({
      payout_method: 'UPI',
      account_holder_name: '',
      account_number: '',
      ifsc_code: '',
      upi_id: '',
    });
    expect(toPub('BANK_ACCOUNT', { status: 'PENDING', bank: { payout_method: 'UPI' } } as never, { reveal: true }).bank?.account_number).toBe('');
  });
});
