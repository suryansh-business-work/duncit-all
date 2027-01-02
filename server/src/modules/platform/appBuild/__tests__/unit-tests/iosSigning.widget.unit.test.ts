/**
 * The countdown widget's signing: its own App ID and profile, made once per
 * certificate through the App Store Connect key, and refused where it cannot be.
 */
import { iosWidgetSigning } from '../../iosSigning.widget';
import { IosSigningModel } from '../../iosSigning.model';
import { IosWidgetSigningModel } from '../../iosWidgetSigning.model';
import { ascToken, createAppStoreProfile, ensureBundleId, ensureCapabilities } from '../../appStoreConnect.gateway';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';

jest.mock('@modules/platform/mobileApp/mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('../../appBuild.model', () => ({ AppBuildModel: {}, APP_BUILD_APPS: ['DUNCIT', 'CRM', 'VENUE'] }));
jest.mock('../../iosSigning.model', () => ({ IosSigningModel: { findOne: jest.fn() } }));
jest.mock('../../iosWidgetSigning.model', () => ({ IosWidgetSigningModel: { findOne: jest.fn(), create: jest.fn() } }));
jest.mock('../../appStoreConnect.gateway', () => ({
  ascToken: jest.fn(),
  createAppStoreProfile: jest.fn(),
  ensureBundleId: jest.fn(),
  ensureCapabilities: jest.fn(),
}));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

const ENV: Record<string, string> = {
  APP_STORE_CONNECT_ISSUER_ID: 'issuer-1',
  APP_STORE_CONNECT_KEY_ID: 'KEY1',
  APP_STORE_CONNECT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- AAAA -----END PRIVATE KEY-----',
  APP_STORE_CONNECT_BUNDLE_ID: 'com.duncit.mobile',
  APP_STORE_CONNECT_VENUE_BUNDLE_ID: 'com.duncit.venuestudio',
};

const identity = (doc: unknown) => (IosSigningModel.findOne as jest.Mock).mockReturnValue({ sort: () => Promise.resolve(doc) });
const stored = (doc: unknown) =>
  (IosWidgetSigningModel.findOne as jest.Mock).mockReturnValue({ sort: () => Promise.resolve(doc) });
const member = { certificate_id: 'cert1', expires_at: new Date('2030-01-01T00:00:00Z') };
const made = { bundle_id: 'com.duncit.mobile.countdown', profile_uuid: 'U7', profile_name: 'Widget', profile_base64: 'V0lE' };

beforeEach(() => {
  jest.resetAllMocks();
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => ENV[key] ?? '');
  (ascToken as jest.Mock).mockReturnValue('token');
  (ensureBundleId as jest.Mock).mockResolvedValue('bid-widget');
  (createAppStoreProfile as jest.Mock).mockResolvedValue({ id: 'p1', uuid: 'U7', name: 'Widget', contentBase64: 'V0lE' });
  (IosWidgetSigningModel.create as jest.Mock).mockImplementation(async (fields) => fields);
  identity(member);
  stored(null);
});

describe('iosWidgetSigning', () => {
  it('registers the widget App ID and makes its profile the first time, with no capability', async () => {
    await expect(iosWidgetSigning('DUNCIT', 'ops@duncit.com')).resolves.toEqual(made);

    expect(ensureBundleId).toHaveBeenCalledWith('token', 'com.duncit.mobile.countdown');
    expect(createAppStoreProfile).toHaveBeenCalledWith(
      'token',
      'bid-widget',
      'cert1',
      expect.stringMatching(/^com duncit mobile countdown App Store \d+$/)
    );
    expect(ensureCapabilities).not.toHaveBeenCalled();
    expect(recordMobileAudit).toHaveBeenCalledWith(
      expect.objectContaining({ app: 'DUNCIT', action: 'SIGNING_GENERATED', actor: 'ops@duncit.com' })
    );
  });

  it('uses a studio app’s own bundle ID', async () => {
    await iosWidgetSigning('VENUE', 'ops@duncit.com');

    expect(ensureBundleId).toHaveBeenCalledWith('token', 'com.duncit.venuestudio.countdown');
  });

  it('hands back the profile already made on this certificate', async () => {
    stored(made);

    await expect(iosWidgetSigning('DUNCIT', 'ops@duncit.com')).resolves.toEqual(made);

    expect(IosWidgetSigningModel.findOne).toHaveBeenCalledWith({
      bundle_id: 'com.duncit.mobile.countdown',
      certificate_id: 'cert1',
    });
    expect(createAppStoreProfile).not.toHaveBeenCalled();
  });

  it('is not for Duncit CRM', async () => {
    await expect(iosWidgetSigning('CRM', 'ops@duncit.com')).rejects.toThrow('Duncit CRM has no countdown widget.');
    expect(ensureBundleId).not.toHaveBeenCalled();
  });

  it('refuses without a member identity, or with an expired one', async () => {
    identity(null);
    await expect(iosWidgetSigning('DUNCIT', 'x')).rejects.toThrow('No iOS signing files yet');
    identity({ ...member, expires_at: new Date(0) });
    await expect(iosWidgetSigning('DUNCIT', 'x')).rejects.toThrow('has expired');
  });

  it('answers with Apple’s refusal in words', async () => {
    (ensureBundleId as jest.Mock).mockRejectedValueOnce(new Error('Apple said no'));
    await expect(iosWidgetSigning('DUNCIT', 'x')).rejects.toThrow('Apple said no');
    (ensureBundleId as jest.Mock).mockRejectedValueOnce('plain refusal');
    await expect(iosWidgetSigning('DUNCIT', 'x')).rejects.toThrow('plain refusal');
  });
});
