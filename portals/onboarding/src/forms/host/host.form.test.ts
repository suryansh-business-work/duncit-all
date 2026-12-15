import { describe, expect, it } from 'vitest';
import { subYears, format } from 'date-fns';
// Import via the top-level barrel so both forms/host.form.ts and the schema module are covered.
import {
  hostStep1Schema,
  hostStep2Schema,
  hostStep3Schema,
  hostEditSchema,
  hostCreateSchema,
  hostEditInitialValues,
  hostCreateInitialValues,
  toHostEditVariables,
  toHostCreateVariables,
} from '../host.form';

const adultDob = format(subYears(new Date(), 30), 'yyyy-MM-dd');

const step1 = { full_name: 'Asha Rao', email: 'asha@duncit.com', phone: '+919876543210', dob: adultDob };
const step2 = { aadhar_number: '123412341234', pan_number: 'ABCDE1234F', passport_photo_url: 'x' };
const step3 = {
  police_verification_url: 'x',
  full_address: '123 Main Street',
  bank_account: { payout_method: 'UPI', account_holder_name: 'Asha', account_number: '', ifsc_code: '', upi_id: 'asha@okhdfc' },
  tags: ['a'],
};

const isValid = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('host step schemas', () => {
  it('validates step1 and rejects bad email/phone/dob', () => {
    expect(isValid(hostStep1Schema, step1)).toBe(true);
    expect(isValid(hostStep1Schema, { ...step1, email: 'bad' })).toBe(false);
    expect(isValid(hostStep1Schema, { ...step1, phone: 'abc' })).toBe(false);
    expect(
      isValid(hostStep1Schema, { ...step1, dob: format(subYears(new Date(), 5), 'yyyy-MM-dd') }),
    ).toBe(false);
  });

  it('asks for a document number only while its switch is on', () => {
    const empty = { ...step2, aadhar_number: '', pan_number: '' };
    expect(isValid(hostStep2Schema, empty)).toBe(false);
    expect(isValid(hostStep2Schema, { ...empty, aadhar_required: false })).toBe(false);
    expect(isValid(hostStep2Schema, { ...empty, aadhar_required: false, pan_required: false })).toBe(true);
    // A half-typed number behind a switched-off field blocks nothing.
    expect(isValid(hostStep2Schema, { ...step2, aadhar_number: '12', aadhar_required: false })).toBe(true);
  });

  it('turns every document switch on by default', () => {
    expect(hostStep2Schema.parse(step2)).toMatchObject({ aadhar_required: true, pan_required: true, aadhar_image_url: '', pan_image_url: '' });
    expect(hostStep3Schema.parse(step3).police_verification_required).toBe(true);
    expect(hostEditInitialValues(null).step2).toMatchObject({ aadhar_required: true, pan_required: true });
    expect(hostEditInitialValues({ aadhar_required: false }).step2.aadhar_required).toBe(false);
    expect(hostCreateInitialValues.step3.police_verification_required).toBe(true);
  });

  it('does not store a half-typed number from a switched-off document', () => {
    const sent = toHostCreateVariables(
      { target_user_id: 'u1', step1, step2: { ...step2, aadhar_required: false, aadhar_number: '12' }, step3 },
      false,
    );
    expect(sent.step2.aadhar_number).toBe('');
    expect(sent.step2.pan_number).toBe('ABCDE1234F');
    expect(sent.step2.aadhar_required).toBe(false);
  });

  it('demands a valid number for each switched-on ID document, under that document', () => {
    const passport = { kind: 'PASSPORT', number: 'K1234567', image_url: '' };
    expect(isValid(hostStep2Schema, { ...step2, id_documents: [passport] })).toBe(true);
    const result = hostStep2Schema.safeParse({
      ...step2,
      id_documents: [passport, { kind: 'VOTER_ID', number: '', image_url: '' }, { kind: 'DRIVING_LICENCE', number: 'MH02', image_url: '' }],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([
      ['id_documents.1.number', 'required'],
      ['id_documents.2.number', 'invalid'],
    ]);
    expect(isValid(hostStep2Schema, { ...step2, id_documents: [{ kind: 'RATION_CARD', number: '123456', image_url: '' }] })).toBe(false);
  });

  it('starts with no ID document switched on, reads the stored ones, and sends them cleaned', () => {
    expect(hostCreateInitialValues.step2.id_documents).toEqual([]);
    expect(hostEditInitialValues(null).step2.id_documents).toEqual([]);
    const stored = [{ kind: 'ELECTRICITY_BILL', number: '0123/456-789', image_url: 'https://i/b.jpg' }];
    const values = hostEditInitialValues({ id_documents: stored });
    expect(values.step2.id_documents).toEqual(stored);
    const sent = toHostCreateVariables({ target_user_id: 'u1', step1, step2: { ...step2, id_documents: stored as never }, step3 }, false);
    expect(sent.step2.id_documents).toEqual([{ kind: 'ELECTRICITY_BILL', number: '0123456789', image_url: 'https://i/b.jpg' }]);
  });

  it('validates step2 aadhar/pan', () => {
    expect(isValid(hostStep2Schema, step2)).toBe(true);
    expect(isValid(hostStep2Schema, { ...step2, aadhar_number: '12' })).toBe(false);
    expect(isValid(hostStep2Schema, { ...step2, pan_number: 'bad' })).toBe(false);
  });

  it('validates step3', () => {
    expect(isValid(hostStep3Schema, step3)).toBe(true);
    expect(isValid(hostStep3Schema, { ...step3, full_address: 'x' })).toBe(false);
    // Police verification is optional at onboarding — a reviewer may approve
    // before the document arrives. Length is still capped when present.
    expect(isValid(hostStep3Schema, { ...step3, police_verification_url: '' })).toBe(true);
    expect(
      isValid(hostStep3Schema, { ...step3, police_verification_url: 'x'.repeat(1001) }),
    ).toBe(false);
  });

  it('validates edit and create wrappers', () => {
    expect(isValid(hostEditSchema, { step1, step2, step3, status: 'APPROVED' })).toBe(true);
    expect(isValid(hostEditSchema, { step1, step2, step3, status: 'BOGUS' })).toBe(false);
    expect(isValid(hostCreateSchema, { target_user_id: 'u1', step1, step2, step3 })).toBe(true);
    expect(isValid(hostCreateSchema, { target_user_id: '', step1, step2, step3 })).toBe(false);
  });
});

describe('host initial values + variable mappers', () => {
  it('builds blank edit values from null', () => {
    const values = hostEditInitialValues(null);
    expect(values.step1.full_name).toBe('');
    expect(values.step1.dob).toBe('');
    expect(values.status).toBe('APPROVED');
  });

  it('builds edit values from a host, formatting dob and showing the local phone digits', () => {
    const values = hostEditInitialValues({
      full_name: 'Asha',
      email: 'asha@duncit.com',
      // The meeting flow stores "+91 9876543210" — the dialog shows the bare
      // 10 digits (and the old spaced form would fail its own phone rule).
      phone: '+91 9876543210',
      dob: '1990-05-01T00:00:00.000Z',
      status: 'SUBMITTED',
      bank_account: { payout_method: 'UPI', upi_id: 'asha@okhdfc' },
      tags: ['vip'],
    });
    expect(values.step1.phone).toBe('9876543210');
    expect(values.step1.dob).toBe('1990-05-01');
    expect(values.status).toBe('SUBMITTED');
    expect(values.step3.tags).toEqual(['vip']);
  });

  it("fills the phone, birth date and address from the host's user account where the host's own are blank", () => {
    const account = { phone: '+91 9123456780', dob: '1992-03-04T00:00:00.000Z', full_address: '7 Lake Road, Pune' };

    const blankHost = hostEditInitialValues({ full_name: 'Asha', phone: '', dob: null, full_address: '' }, account);
    expect(blankHost.step1.phone).toBe('9123456780');
    expect(blankHost.step1.dob).toBe('1992-03-04');
    expect(blankHost.step3.full_address).toBe('7 Lake Road, Pune');

    const noHostRecord = hostEditInitialValues(null, account);
    expect(noHostRecord.step1.phone).toBe('9123456780');
    expect(noHostRecord.step1.dob).toBe('1992-03-04');
    expect(noHostRecord.step3.full_address).toBe('7 Lake Road, Pune');
  });

  it("keeps the host's own phone, birth date and address over the account's", () => {
    const values = hostEditInitialValues(
      { phone: '+91 9876543210', dob: '1990-05-01T00:00:00.000Z', full_address: '1 Hill Street' },
      { phone: '+91 9123456780', dob: '1992-03-04T00:00:00.000Z', full_address: '7 Lake Road, Pune' },
    );

    expect(values.step1.phone).toBe('9876543210');
    expect(values.step1.dob).toBe('1990-05-01');
    expect(values.step3.full_address).toBe('1 Hill Street');
  });

  it('leaves them blank when neither the host nor the account has them', () => {
    const values = hostEditInitialValues({ full_name: 'Asha' }, { phone: null, dob: null, full_address: null });

    expect(values.step1.phone).toBe('');
    expect(values.step1.dob).toBe('');
    expect(values.step3.full_address).toBe('');
  });

  it('hydrates and maps host categories (ids only) for the edit form', () => {
    const values = hostEditInitialValues({
      status: 'APPROVED',
      host_categories: [
        {
          super_category_id: 's1', category_id: 'c1', sub_category_id: 'x1',
          super_category_name: 'For You', category_name: 'Sports', sub_category_name: 'Badminton',
          request_no: 'HOSTREQ-1',
        },
        // Ids present but names/request_no missing → fields default to ''.
        { super_category_id: 's2', category_id: 'c2', sub_category_id: 'x2' },
        // Incomplete triple is dropped during hydration.
        { super_category_id: 's3', category_id: '', sub_category_id: '' },
      ],
    });
    expect(values.categories).toHaveLength(2);
    expect(values.categories?.[0]).toMatchObject({ sub_category_name: 'Badminton', request_no: 'HOSTREQ-1' });
    expect(values.categories?.[1]).toMatchObject({
      super_category_id: 's2', super_category_name: '', category_name: '', sub_category_name: '', request_no: '',
    });

    const mapped = toHostEditVariables({ step1, step2, step3, status: 'APPROVED', categories: values.categories } as never);
    expect(mapped.categories).toEqual([
      { super_category_id: 's1', category_id: 'c1', sub_category_id: 'x1' },
      { super_category_id: 's2', category_id: 'c2', sub_category_id: 'x2' },
    ]);
  });

  it('maps edit and create variables', () => {
    const edit = toHostEditVariables({ step1, step2, step3, status: 'APPROVED' } as never);
    expect(edit.status).toBe('APPROVED');
    expect(edit.step1.full_name).toBe('Asha Rao');
    expect(edit.categories).toEqual([]);

    const created = toHostCreateVariables({ ...hostCreateInitialValues, target_user_id: 'u1', step1, step2, step3 } as never, true);
    expect(created.submit).toBe(true);
    expect(created.target_user_id).toBe('u1');
    expect(toHostCreateVariables({ ...hostCreateInitialValues, target_user_id: 'u1', step1, step2, step3 } as never, false).submit).toBe(false);
  });
});
