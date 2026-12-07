import { model } from 'mongoose';
import { IntelGmailAccountModel } from '@modules/ai/intel/connectors/gmail/gmailAccount.model';
import { SocialAccountModel } from '@modules/crm/marketing/social/social.model';
import '@modules/crm/marketing/social/social.connect.pending';
import { AisensyAccountModel } from '@modules/platform/aisensy/aisensy.accounts.model';
import { GoogleDriveAccountModel } from '@modules/platform/googleDrive/googleDriveAccount.model';
import { OpenWaSettingsModel } from '@modules/platform/openwa/openwa.model';
import { HrBankChangeRequestModel } from '@modules/hr/bankRequest/bankRequest.model';
import { HrEmployeeModel } from '@modules/hr/employee/employee.model';
import { HrPayrollLineModel } from '@modules/hr/payroll/payroll.model';
import { PortalSecurityVerificationModel } from '@modules/portals/portalSecurity/portalSecurity.model';
import { EXCLUDED_COLLECTIONS, SCRUBBED_FIELDS } from '../../dataClone.config';

/**
 * The production → staging clone never copies values sealed with production's SOCIAL_TOKEN_KEY:
 * staging cannot open them ("the stored social token could not be opened"), and each is a login
 * to a real production account. Names come from the models, so a renamed collection fails here.
 */
describe('EXCLUDED_COLLECTIONS', () => {
  it('leaves out every collection that stores sealed credentials', () => {
    const sealed = [
      SocialAccountModel,
      model('SocialPendingConnect'),
      AisensyAccountModel,
      GoogleDriveAccountModel,
      IntelGmailAccountModel,
      OpenWaSettingsModel,
    ].map((m) => m.collection.name);
    expect(sealed).toEqual(['socialaccounts', 'socialpendingconnects', 'aisensy_accounts', 'google_drive_accounts', 'intel_gmail_accounts', 'openwasettings']);
    expect(EXCLUDED_COLLECTIONS).toEqual(expect.arrayContaining(sealed));
  });

  it('leaves out bank change requests, whose sealed account number is required and cannot be blanked', () => {
    expect(HrBankChangeRequestModel.collection.name).toBe('hr_bank_change_requests');
    expect(HrBankChangeRequestModel.schema.path('account_number_sealed').isRequired).toBe(true);
    expect(EXCLUDED_COLLECTIONS).toContain('hr_bank_change_requests');
  });

  it('names each collection once', () => {
    expect(new Set(EXCLUDED_COLLECTIONS).size).toBe(EXCLUDED_COLLECTIONS.length);
  });
});

describe('SCRUBBED_FIELDS', () => {
  const models = [HrEmployeeModel, HrPayrollLineModel, PortalSecurityVerificationModel];

  it('blanks the sealed bank, PAN, address and location fields of the collections the clone copies', () => {
    expect(Object.keys(SCRUBBED_FIELDS)).toEqual(models.map((m) => m.collection.name));
    for (const name of Object.keys(SCRUBBED_FIELDS)) expect(EXCLUDED_COLLECTIONS).not.toContain(name);
  });

  it('names only real fields that may be null, so a blanked record still passes its schema', () => {
    for (const m of models) {
      for (const field of SCRUBBED_FIELDS[m.collection.name]) {
        const path = m.schema.path(field);
        expect([m.modelName, field, Boolean(path), Boolean(path?.isRequired)]).toEqual([m.modelName, field, true, false]);
      }
    }
  });
});
