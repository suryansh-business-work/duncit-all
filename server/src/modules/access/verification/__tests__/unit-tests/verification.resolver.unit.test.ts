const service = {
  listForUser: jest.fn(),
  tableForUser: jest.fn(),
  submit: jest.fn(),
  submitAddress: jest.fn(),
  submitAadhaar: jest.fn(),
  submitPan: jest.fn(),
  submitBank: jest.fn(),
  refreshBank: jest.fn(),
  review: jest.fn(),
  options: jest.fn(),
  requestAadhaarOtp: jest.fn(),
  verifyAadhaarOtp: jest.fn(),
  requestNumberOtp: jest.fn(),
  confirmNumberOtp: jest.fn(),
};
const settings = { getVerificationSettings: jest.fn(), updateVerificationSettings: jest.fn() };
const logTable = jest.fn();
const leadVerifications = jest.fn();
jest.mock('../../verification.service', () => ({ verificationService: service }));
jest.mock('../../verification.settings', () => settings);
jest.mock('../../verificationLog.service', () => ({ verificationLogsTable: (...a: unknown[]) => logTable(...a) }));
jest.mock('@modules/crm/leadUserMatch/leadVerifications', () => ({ crmLeadVerifications: (...a: unknown[]) => leadVerifications(...a) }));

import { makeContext } from '@test/harness';
import { verificationResolvers } from '../../verification.resolver';
import { verificationTypeDefs } from '../../verification.schema';

const USER = 'b'.repeat(24);
const ADMIN = 'c'.repeat(24);
const member = makeContext({ id: USER, roles: ['USER'] });
const support = makeContext({ id: ADMIN, roles: ['SUPPORT_USER'] });
const anonymous = makeContext(null);
const onboarding = makeContext({ id: ADMIN, roles: ['ONBOARDING_MANAGER'] });
const crm = makeContext({ id: ADMIN, roles: ['CRM_MANAGER'] });
const { Query, Mutation } = verificationResolvers;

describe('verification resolvers — who may do what', () => {
  it('lets the signed-in person read and submit only their own verifications', async () => {
    await Query.myVerifications({}, { types: ['PAN'] }, member);
    expect(service.listForUser).toHaveBeenCalledWith(USER, ['PAN']);

    await Mutation.submitAadhaarVerification({}, { aadhaar_number: '499118665246', document_url: 'https://x/a.png' }, member);
    expect(service.submitAadhaar).toHaveBeenCalledWith(USER, '499118665246', 'https://x/a.png');

    await Mutation.submitPanVerification({}, { pan_number: 'ABCDE1234F', document_url: 'https://x/p.png' }, member);
    expect(service.submitPan).toHaveBeenCalledWith(USER, 'ABCDE1234F', 'https://x/p.png');

    const input = { payout_method: 'UPI', account_holder_name: 'Asha', upi_id: 'asha@okhdfc' };
    await Mutation.submitBankVerification({}, { input }, member);
    expect(service.submitBank).toHaveBeenCalledWith(USER, input);

    await Mutation.refreshBankVerification({}, {}, member);
    expect(service.refreshBank).toHaveBeenCalledWith(USER);

    await Mutation.submitVerification({}, { type: 'IDENTITY', document_url: 'https://x/i.png' }, member);
    expect(service.submit).toHaveBeenCalledWith(USER, 'IDENTITY', 'https://x/i.png');

    const address = { line1: '1 MG Road', city: 'Delhi', state: 'DL', pincode: '110001' };
    await Mutation.submitAddressVerification({}, address, member);
    expect(service.submitAddress).toHaveBeenCalledWith(USER, address);
  });

  it('refuses every self-service call without a signed-in person', () => {
    expect(() => Query.myVerifications({}, {}, anonymous)).toThrow();
    expect(() => Mutation.submitAadhaarVerification({}, { aadhaar_number: '', document_url: '' }, anonymous)).toThrow();
    expect(() => Mutation.submitPanVerification({}, { pan_number: '', document_url: '' }, anonymous)).toThrow();
    expect(() => Mutation.submitBankVerification({}, { input: {} }, anonymous)).toThrow();
    expect(() => Mutation.refreshBankVerification({}, {}, anonymous)).toThrow();
    expect(service.submitBank).not.toHaveBeenCalled();
  });

  it('keeps reading another user and reviewing to staff, with numbers revealed', async () => {
    await Query.userVerifications({}, { user_id: USER, types: null }, support);
    expect(service.listForUser).toHaveBeenCalledWith(USER, null, { reveal: true });

    await Query.userVerificationsTable({}, { user_id: USER, query: { page: 1 } }, support);
    expect(service.tableForUser).toHaveBeenCalledWith(USER, { page: 1 });

    await Mutation.reviewVerification({}, { user_id: USER, type: 'PAN', status: 'APPROVED' }, support);
    expect(service.review).toHaveBeenCalledWith(ADMIN, USER, 'PAN', 'APPROVED', undefined);
  });

  it('refuses the staff calls to an ordinary member', () => {
    expect(() => Query.userVerifications({}, { user_id: USER }, member)).toThrow();
    expect(() => Query.userVerificationsTable({}, { user_id: USER }, member)).toThrow();
    expect(() => Mutation.reviewVerification({}, { user_id: USER, type: 'PAN', status: 'APPROVED' }, member)).toThrow();
    expect(service.review).not.toHaveBeenCalled();
  });
});

describe('vendor KYC, settings, logs and the CRM tab — who may do what', () => {
  it('lets the signed-in person read their options and run the Aadhaar OTP for themselves only', async () => {
    await Query.myVerificationOptions({}, {}, member);
    expect(service.options).toHaveBeenCalledWith(USER);
    await Mutation.requestAadhaarOtp({}, { aadhaar_number: '499118665246' }, member);
    expect(service.requestAadhaarOtp).toHaveBeenCalledWith(USER, '499118665246');
    await Mutation.verifyAadhaarOtp({}, { otp: '123456' }, member);
    expect(service.verifyAadhaarOtp).toHaveBeenCalledWith(USER, '123456');
    await Mutation.submitPanVerification({}, { pan_number: 'ABCDE1234F' }, member);
    expect(service.submitPan).toHaveBeenLastCalledWith(USER, 'ABCDE1234F', undefined);
  });

  it('sends and checks a phone or WhatsApp code for the signed-in person’s own account only', async () => {
    await Mutation.requestMyNumberVerificationOtp({}, { field: 'PHONE' }, member);
    expect(service.requestNumberOtp).toHaveBeenCalledWith(USER, 'PHONE');
    await Mutation.confirmMyNumberVerificationOtp({}, { field: 'WHATSAPP', otp: '123456' }, member);
    expect(service.confirmNumberOtp).toHaveBeenCalledWith(USER, 'WHATSAPP', '123456');
    service.requestNumberOtp.mockClear();
    expect(() => Mutation.requestMyNumberVerificationOtp({}, { field: 'PHONE' }, anonymous)).toThrow();
    expect(() => Mutation.confirmMyNumberVerificationOtp({}, { field: 'PHONE', otp: '1' }, anonymous)).toThrow();
    expect(service.requestNumberOtp).not.toHaveBeenCalled();
  });

  it('refuses the self-service vendor calls without a signed-in person', () => {
    expect(() => Query.myVerificationOptions({}, {}, anonymous)).toThrow();
    expect(() => Mutation.requestAadhaarOtp({}, { aadhaar_number: '499118665246' }, anonymous)).toThrow();
    expect(() => Mutation.verifyAadhaarOtp({}, { otp: '123456' }, anonymous)).toThrow();
    expect(service.requestAadhaarOtp).not.toHaveBeenCalled();
  });

  it('gives Settings to onboarding managers and logs the actor as the signed-in one', async () => {
    await Query.verificationSettings({}, {}, onboarding);
    expect(settings.getVerificationSettings).toHaveBeenCalled();
    await Mutation.updateVerificationSettings({}, { input: { kyc_vendor: 'SANDBOX' } }, onboarding);
    expect(settings.updateVerificationSettings).toHaveBeenCalledWith(ADMIN, { kyc_vendor: 'SANDBOX' });
  });

  it('keeps Settings from members, support staff and CRM managers', () => {
    for (const ctx of [member, support, crm, anonymous]) {
      expect(() => Query.verificationSettings({}, {}, ctx)).toThrow();
      expect(() => Mutation.updateVerificationSettings({}, { input: { kyc_vendor: 'NONE' } }, ctx)).toThrow();
    }
    expect(settings.updateVerificationSettings).not.toHaveBeenCalled();
  });

  it('opens the trail to onboarding managers and reviewing admins, not to members or CRM', async () => {
    await Query.verificationLogsTable({}, { query: { page: 1 } }, onboarding);
    expect(logTable).toHaveBeenLastCalledWith({ page: 1 }, undefined);
    await Query.verificationLogsTable({}, { user_id: USER, query: null }, support);
    expect(logTable).toHaveBeenLastCalledWith(null, USER);
    expect(() => Query.verificationLogsTable({}, {}, member)).toThrow();
    expect(() => Query.verificationLogsTable({}, {}, crm)).toThrow();
  });

  it('opens a lead’s verifications to CRM managers only', async () => {
    await Query.crmLeadVerifications({}, { entity_type: 'HOST_LEAD', lead_id: USER }, crm);
    expect(leadVerifications).toHaveBeenCalledWith('HOST_LEAD', USER);
    for (const ctx of [member, onboarding, support]) {
      expect(() => Query.crmLeadVerifications({}, { entity_type: 'HOST_LEAD', lead_id: USER }, ctx)).toThrow();
    }
    expect(leadVerifications).toHaveBeenCalledTimes(1);
  });
});

describe('verification schema — backward compatible contract', () => {
  it('keeps every field and argument older apps send, and adds the KYC ones as optional', () => {
    expect(verificationTypeDefs).toMatch(/myVerifications\(types: \[VerificationType!\]\): \[Verification!\]!/);
    expect(verificationTypeDefs).toMatch(/submitVerification\(type: VerificationType!, document_url: String!\): Verification!/);
    for (const value of ['IDENTITY', 'ADDRESS', 'EMAIL', 'AADHAAR', 'PAN', 'BANK_ACCOUNT']) {
      expect(verificationTypeDefs).toContain(`    ${value}\n`);
    }
    // The PAN card became optional (a vendor checks the number); old apps still send it.
    expect(verificationTypeDefs).toContain('submitPanVerification(pan_number: String!, document_url: String): Verification!');
    for (const field of ['aadhaar_last4: String', 'pan_number: String', 'bank: VerificationBank', 'bank_check: VerificationBankCheck', 'vendor_check: VerificationVendorCheck']) {
      expect(verificationTypeDefs).toContain(field);
    }
  });
});
