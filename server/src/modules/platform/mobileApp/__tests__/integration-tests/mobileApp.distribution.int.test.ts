/**
 * Organization access: what may be saved as an Organization ID, what clears a
 * confirmation, and what a person may never confirm. Plus the audit trail every
 * one of those leaves.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('../../mobileApp.visibility', () => ({ readPublicVisibility: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { IosSigningModel } from '@modules/platform/appBuild/iosSigning.model';
import { mobileAppAuditTable, recordMobileAudit } from '../../mobileApp.audit';
import {
  checkMobileVisibility,
  confirmMobileDistribution,
  updateMobileDistribution,
  type MobileDistributionInput,
} from '../../mobileApp.distribution';
import { MobileAppAuditModel } from '../../mobileApp.model';
import { mobileAppState } from '../../mobileApp.state';
import { readPublicVisibility } from '../../mobileApp.visibility';

const BY = 'ops@duncit.com';
const VALUES: Record<string, string> = {
  GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm',
  APP_STORE_CONNECT_CRM_BUNDLE_ID: 'com.duncit.crm',
  APP_STORE_CONNECT_ISSUER_ID: 'ISSUERID12345',
  APP_STORE_CONNECT_KEY_ID: '2X9R4HXF34',
  APP_STORE_CONNECT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----',
};

const input = (over: Partial<MobileDistributionInput> = {}): MobileDistributionInput => ({
  organizations: [{ organization_id: 'LC0123abcd', name: 'Duncit', description: 'Head office' }],
  enrollment_status: 'CONFIRMED',
  distribution_status: 'CONFIRMED',
  management_status: 'IN_PROGRESS',
  ...over,
});
const apple = (over: Partial<MobileDistributionInput> = {}) => input({ organizations: [{ organization_id: '2168850' }], ...over });

beforeEach(() => {
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => VALUES[key] ?? '');
  (readPublicVisibility as jest.Mock).mockResolvedValue({ visible: 'NO', detail: 'No public page.' });
});

describe('saving', () => {
  it('keeps the organizations and the progress, and leaves an entry in the audit trail', async () => {
    const state = await updateMobileDistribution('CRM', 'ANDROID', input({ organizations: [{ organization_id: ' LC0123abcd ', name: ' Duncit ' }] }), BY);
    expect(state.organizations.map((o) => [o.organization_id, o.name, o.description])).toEqual([['LC0123abcd', 'Duncit', '']]);
    expect(state).toMatchObject({ enrollment_status: 'CONFIRMED', management_status: 'IN_PROGRESS', updated_by: BY, confirmed_at: null });
    const audit = await mobileAppAuditTable('CRM');
    expect(audit.rows[0]).toMatchObject({ action: 'DISTRIBUTION_SAVED', platform: 'ANDROID', actor: BY, app: 'CRM' });
  });

  it('refuses organizations for the public application', async () => {
    await expect(updateMobileDistribution('DUNCIT', 'ANDROID', input(), BY)).rejects.toThrow('Duncit is a public application');
    await expect(confirmMobileDistribution('DUNCIT', 'IOS', '', BY)).rejects.toThrow('Duncit is a public application');
  });

  it.each([
    ['a package name', 'com.duncit.crm', 'is the package name, not an Organization ID'],
    ['a developer account ID', '1234567890123456789', 'does not look like an Organization ID'],
    ['an empty one', '   ', 'does not look like an Organization ID'],
  ])('refuses %s as a Google Organization ID', async (_what, id, message) => {
    await expect(updateMobileDistribution('CRM', 'ANDROID', input({ organizations: [{ organization_id: id }] }), BY)).rejects.toThrow(message);
  });

  it.each([
    ['the bundle ID', 'com.duncit.crm', 'is the bundle ID, not an Organization ID'],
    ['the Key ID', '2x9r4hxf34', 'is the App Store Connect Key ID'],
    ['the Issuer ID', 'ISSUERID12345', 'is the App Store Connect Issuer ID'],
    ['the Team ID', 'TEAM123456', 'is the Apple Developer Team ID'],
    ['a dashed UUID', '69a6de70-03db-47e3', 'does not look like an Organization ID'],
  ])('refuses %s as an Apple Organization ID', async (_what, id, message) => {
    await IosSigningModel.create({
      app: 'CRM', bundle_id: 'com.duncit.crm', team_id: 'TEAM123456', certificate_id: 'c', certificate_base64: 'x', private_key_pem: 'k', profile_id: 'p', profile_uuid: 'u', profile_base64: 'b',
    });
    await expect(updateMobileDistribution('CRM', 'IOS', apple({ organizations: [{ organization_id: id }] }), BY)).rejects.toThrow(message);
  });

  it('refuses the same organization twice, too many of them, and an unknown status', async () => {
    const twice = [{ organization_id: 'LC0123abcd' }, { organization_id: 'LC0123abcd' }];
    await expect(updateMobileDistribution('CRM', 'ANDROID', input({ organizations: twice }), BY)).rejects.toThrow('is listed twice');
    const many = Array.from({ length: 1001 }, (_v, i) => ({ organization_id: `LC${String(i).padStart(6, '0')}` }));
    await expect(updateMobileDistribution('CRM', 'ANDROID', input({ organizations: many }), BY)).rejects.toThrow('At most 1000 organizations');
    await expect(updateMobileDistribution('CRM', 'ANDROID', input({ enrollment_status: 'DONE' as never }), BY)).rejects.toThrow('not a setup status');
  });

  it('takes an Apple ID with no App Store Connect key or signing files to compare it with', async () => {
    (getRuntimeEnvValue as jest.Mock).mockResolvedValue('');
    await expect(updateMobileDistribution('CRM', 'IOS', apple(), BY)).resolves.toMatchObject({ updated_by: BY });
  });
});

describe('confirming', () => {
  it('keeps who said it, when and why — and stays a person’s word', async () => {
    await updateMobileDistribution('CRM', 'ANDROID', input(), BY);
    const state = await confirmMobileDistribution('CRM', 'ANDROID', '  Checked in Play Console  ', BY);
    expect(state).toMatchObject({ confirmed_by: BY, confirmation_note: 'Checked in Play Console' });
    expect(state.confirmed_at).toBeInstanceOf(Date);
    const actions = (await mobileAppAuditTable('CRM')).rows.map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['DISTRIBUTION_SAVED', 'VISIBILITY_CHECKED', 'DISTRIBUTION_CONFIRMED']));
  });

  it('is refused while anything is missing', async () => {
    await updateMobileDistribution('CRM', 'IOS', apple({ distribution_status: 'IN_PROGRESS' }), BY);
    await expect(confirmMobileDistribution('CRM', 'IOS', '', BY)).rejects.toThrow('Finish the setup first: the private distribution setting.');
  });

  it('is refused while the store shows a public page, whatever a person says', async () => {
    await updateMobileDistribution('CRM', 'ANDROID', input(), BY);
    (readPublicVisibility as jest.Mock).mockResolvedValue({ visible: 'YES', detail: 'Google Play shows a public page.' });
    await expect(confirmMobileDistribution('CRM', 'ANDROID', '', BY)).rejects.toThrow('It cannot be confirmed as private');
    expect((await mobileAppState('CRM', 'ANDROID')).confirmed_at).toBeNull();
  });

  it('is cleared by different organizations and by a step taken back, and kept by a re-save of the same', async () => {
    await updateMobileDistribution('CRM', 'ANDROID', input(), BY);
    await confirmMobileDistribution('CRM', 'ANDROID', '', BY);
    const same = await updateMobileDistribution('CRM', 'ANDROID', input({ management_status: 'CONFIRMED' }), BY);
    expect(same.confirmed_at).toBeInstanceOf(Date);
    const more = await updateMobileDistribution('CRM', 'ANDROID', input({ organizations: [{ organization_id: 'LC0123abcd' }, { organization_id: 'C0123wxyz' }] }), BY);
    expect(more).toMatchObject({ confirmed_at: null, confirmed_by: '', confirmation_note: '' });
    await confirmMobileDistribution('CRM', 'ANDROID', '', BY);
    const undone = await updateMobileDistribution('CRM', 'ANDROID', input({ organizations: [{ organization_id: 'C0123wxyz' }, { organization_id: 'LC0123abcd' }], distribution_status: 'NOT_STARTED' }), BY);
    expect(undone.confirmed_at).toBeNull();
  });

  it('reads the public page on its own, too', async () => {
    const state = await checkMobileVisibility('CRM', 'IOS', BY);
    expect(state.public_check).toMatchObject({ visible: 'NO', detail: 'No public page.' });
    expect(readPublicVisibility).toHaveBeenCalledWith('IOS', 'com.duncit.crm');
  });
});

describe('the audit trail', () => {
  it('shows one application’s entries, never the other’s, newest first', async () => {
    await recordMobileAudit({ app: 'DUNCIT', action: 'SETTINGS_SAVED', summary: 'member', actor: BY });
    await recordMobileAudit({ app: 'CRM', platform: 'IOS', action: 'SIGNING_GENERATED', summary: 'crm', actor: BY });
    const crm = await mobileAppAuditTable('CRM', { page: 1, page_size: 10 });
    expect(crm.rows.map((r) => r.summary)).toEqual(['crm']);
    expect(crm).toMatchObject({ total: 1, page: 1, page_size: 10 });
    expect((await mobileAppAuditTable('DUNCIT')).rows[0]).toMatchObject({ summary: 'member', platform: null });
  });

  it('never fails what it records', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
    jest.spyOn(MobileAppAuditModel, 'create').mockRejectedValueOnce(new Error('mongo down') as never);
    await expect(recordMobileAudit({ app: 'CRM', action: 'SETTINGS_SAVED', summary: '', actor: BY })).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('mobileApp', 'audit', expect.objectContaining({ action: 'SETTINGS_SAVED', app: 'CRM' }));
    error.mockRestore();
  });
});
