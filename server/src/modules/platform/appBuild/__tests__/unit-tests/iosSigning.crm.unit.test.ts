import {
  companionIosSigningBundle,
  crmIosSigningBundle,
  generateCompanionIosSigning,
  generateCrmIosSigning,
  isCompanionApp,
} from '../../iosSigning.crm';
import { IosSigningModel } from '../../iosSigning.model';
import { buildP12 } from '../../iosSigning.crypto';
import { ascToken, createAppStoreProfile, ensureBundleId, ensureCapabilities } from '../../appStoreConnect.gateway';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';

jest.mock('@modules/platform/mobileApp/mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('../../appBuild.model', () => ({ AppBuildModel: { findById: jest.fn() } }));
jest.mock('../../iosSigning.model', () => ({ IosSigningModel: { findOne: jest.fn(), create: jest.fn() } }));
jest.mock('../../iosSigning.crypto', () => ({ buildP12: jest.fn(), certificateTeamId: jest.fn(), newSigningRequest: jest.fn() }));
jest.mock('../../appStoreConnect.gateway', () => ({
  ascToken: jest.fn(),
  createAppStoreProfile: jest.fn(),
  createDistributionCertificate: jest.fn(),
  ensureBundleId: jest.fn(),
  ensureCapabilities: jest.fn(),
  revokeCertificate: jest.fn(),
}));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

const ENV: Record<string, string> = {
  APP_STORE_CONNECT_ISSUER_ID: 'issuer-1',
  APP_STORE_CONNECT_KEY_ID: 'KEY1',
  APP_STORE_CONNECT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- AAAA -----END PRIVATE KEY-----',
  APP_STORE_CONNECT_BUNDLE_ID: 'com.duncit.mobile',
  APP_STORE_CONNECT_CRM_BUNDLE_ID: ' com.duncit.crm ',
  APP_STORE_CONNECT_VENUE_BUNDLE_ID: 'com.duncit.venuestudio',
  APP_STORE_CONNECT_HOST_BUNDLE_ID: 'com.duncit.hoststudio',
};
const setEnv = (over: Record<string, string> = {}) =>
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => ({ ...ENV, ...over })[key] ?? '');

/** The member app's current identity: the certificate the CRM profile rides on. */
const member = (over: Record<string, unknown> = {}) => ({
  _id: 'sig1', bundle_id: 'com.duncit.mobile', team_id: 'TEAM1', certificate_id: 'cert1', certificate_serial: 'S1',
  certificate_base64: 'Q0VSVA==', private_key_pem: 'PEM', profile_uuid: 'U1', profile_name: 'Member', profile_base64: 'TUVN',
  expires_at: new Date('2030-01-01T00:00:00Z'), ...over,
});
/** A .mobileprovision whose entitlements carry push, base64 as Apple hands it over. */
const withPush = (name: string) => Buffer.from(`${name}<key>aps-environment</key><string>production</string>`).toString('base64');

const crm = (over: Record<string, unknown> = {}) =>
  member({ _id: 'crm1', app: 'CRM', bundle_id: 'com.duncit.crm', profile_uuid: 'U2', profile_name: 'CRM', profile_base64: 'Q1JN', ...over });

/** findOne is called twice: the member identity first, then the CRM profile on its certificate. */
const lookups = (memberDoc: unknown, crmDoc: unknown) => {
  const chain = (value: unknown) => ({ sort: () => ({ select: () => Promise.resolve(value) }) });
  (IosSigningModel.findOne as jest.Mock).mockReturnValueOnce(chain(memberDoc)).mockReturnValueOnce(chain(crmDoc));
};

beforeEach(() => {
  // reset, not clear: a refused call leaves its queued CRM lookup unread.
  jest.resetAllMocks();
  setEnv();
  (buildP12 as jest.Mock).mockReturnValue('P12DATA');
  (ascToken as jest.Mock).mockReturnValue('token');
});

describe('generateCrmIosSigning', () => {
  it('makes the CRM profile when there is none, and answers with what is safe to show', async () => {
    lookups(member(), null);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-crm');
    (createAppStoreProfile as jest.Mock).mockResolvedValue({ id: 'p9', uuid: 'U9', name: 'CRM App Store', contentBase64: 'TkVX' });
    (IosSigningModel.create as jest.Mock).mockImplementation(async (fields) => ({ ...fields, _id: 'crm9', created_at: new Date('2026-11-30T00:00:00Z') }));

    const out = await generateCrmIosSigning('ops@duncit.com');

    expect(out).toEqual({
      id: 'crm9', bundle_id: 'com.duncit.crm', team_id: 'TEAM1', certificate_serial: 'S1', profile_name: 'CRM App Store',
      expires_at: '2030-01-01T00:00:00.000Z', created_by: 'ops@duncit.com', created_at: '2026-11-30T00:00:00.000Z',
    });
    expect(JSON.stringify(out)).not.toContain('PEM');
  });

  it('keeps the profile that already fits, without calling Apple', async () => {
    lookups(member(), crm({ created_by: 'ops', created_at: new Date('2026-01-01T00:00:00Z') }));
    await expect(generateCrmIosSigning('ops')).resolves.toMatchObject({ id: 'crm1', bundle_id: 'com.duncit.crm', profile_name: 'CRM' });
    expect(createAppStoreProfile).not.toHaveBeenCalled();
    expect(IosSigningModel.create).not.toHaveBeenCalled();
  });
});

describe('crmIosSigningBundle', () => {
  it('reuses the CRM profile already made on the current certificate, without calling Apple', async () => {
    lookups(member(), crm());
    const out = await crmIosSigningBundle('ci@duncit.com');
    expect(out).toMatchObject({
      team_id: 'TEAM1', bundle_id: 'com.duncit.crm', profile_uuid: 'U2', profile_name: 'CRM', profile_base64: 'Q1JN',
      p12_base64: 'P12DATA', asc_key_id: 'KEY1', asc_issuer_id: 'issuer-1',
    });
    expect(out.p12_password).toMatch(/^[0-9a-f]{32}$/);
    expect(buildP12).toHaveBeenCalledWith('PEM', 'Q0VSVA==', out.p12_password);
    expect(IosSigningModel.findOne).toHaveBeenNthCalledWith(1, { app: { $nin: ['CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'] } });
    expect(IosSigningModel.findOne).toHaveBeenNthCalledWith(2, { app: 'CRM', bundle_id: 'com.duncit.crm', certificate_id: 'cert1' });
    expect(ensureBundleId).not.toHaveBeenCalled();
    expect(createAppStoreProfile).not.toHaveBeenCalled();
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'iosSigningBundle', { by: 'ci@duncit.com', app: 'CRM', certificate_serial: 'S1' });
  });

  it('registers the CRM bundle ID and makes its profile on the member certificate the first time', async () => {
    lookups(member(), null);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-crm');
    (createAppStoreProfile as jest.Mock).mockResolvedValue({ id: 'p9', uuid: 'U9', name: 'com duncit crm App Store 1', contentBase64: 'TkVX' });
    (IosSigningModel.create as jest.Mock).mockImplementation(async (fields) => fields);

    const out = await crmIosSigningBundle('ci@duncit.com');

    expect(ensureBundleId).toHaveBeenCalledWith('token', 'com.duncit.crm');
    expect(createAppStoreProfile).toHaveBeenCalledWith('token', 'bid-crm', 'cert1', expect.stringMatching(/^com duncit crm App Store \d+$/));
    expect(IosSigningModel.create).toHaveBeenCalledWith({
      app: 'CRM', bundle_id: 'com.duncit.crm', team_id: 'TEAM1', certificate_id: 'cert1', certificate_serial: 'S1',
      certificate_base64: 'Q0VSVA==', private_key_pem: 'PEM', profile_id: 'p9', profile_uuid: 'U9',
      profile_name: 'com duncit crm App Store 1', profile_base64: 'TkVX', expires_at: new Date('2030-01-01T00:00:00Z'),
      created_by: 'ci@duncit.com',
    });
    expect(out).toMatchObject({ bundle_id: 'com.duncit.crm', profile_uuid: 'U9', profile_base64: 'TkVX' });
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'crmIosSigningGenerated', {
      by: 'ci@duncit.com', bundle_id: 'com.duncit.crm', certificate_serial: 'S1', profile_uuid: 'U9',
    });
    // The CRM app uses no capability, so its App ID is left as it is.
    expect(ensureCapabilities).not.toHaveBeenCalled();
  });

  it('reports an Apple refusal as bad input and stores nothing', async () => {
    lookups(member(), null);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-crm');
    (createAppStoreProfile as jest.Mock).mockRejectedValue(new Error('A profile could not be created'));
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({
      message: 'A profile could not be created',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(IosSigningModel.create).not.toHaveBeenCalled();
  });

  it('reports a refusal that is not an Error by its text', async () => {
    lookups(member(), null);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-crm');
    (createAppStoreProfile as jest.Mock).mockRejectedValue('Apple is down');
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({ message: 'Apple is down', extensions: { code: 'BAD_USER_INPUT' } });
    expect(IosSigningModel.create).not.toHaveBeenCalled();
  });

  it('refuses a key that cannot sign before calling Apple', async () => {
    lookups(member(), null);
    (ascToken as jest.Mock).mockImplementation(() => {
      throw new Error('bad pem');
    });
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({ message: expect.stringContaining('cannot sign') });
    expect(ensureBundleId).not.toHaveBeenCalled();
  });

  it('refuses when the CRM bundle ID is not set', async () => {
    setEnv({ APP_STORE_CONNECT_CRM_BUNDLE_ID: '  ' });
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({
      message: 'Add the Duncit CRM bundle ID in Environment Variables → App Store Connect.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(IosSigningModel.findOne).not.toHaveBeenCalled();
  });

  it('refuses a CRM bundle ID equal to the member app’s', async () => {
    setEnv({ APP_STORE_CONNECT_CRM_BUNDLE_ID: 'com.duncit.mobile' });
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({ message: expect.stringContaining('must be different') });
  });

  it('refuses when App Store Connect itself is not connected', async () => {
    setEnv({ APP_STORE_CONNECT_KEY_ID: '' });
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({ message: expect.stringContaining('not connected') });
  });

  it('refuses when the member app has no signing identity yet', async () => {
    lookups(null, null);
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({ message: expect.stringContaining('No iOS signing files yet') });
  });

  it('refuses an expired member certificate instead of making a profile on it', async () => {
    lookups(member({ expires_at: new Date(Date.now() - 1000) }), null);
    await expect(crmIosSigningBundle('ci')).rejects.toMatchObject({
      message: 'The iOS signing certificate has expired. Generate new signing files.',
    });
    expect(createAppStoreProfile).not.toHaveBeenCalled();
  });
});

describe('isCompanionApp', () => {
  it('names the apps that ride on the member certificate, and never the member app itself', () => {
    expect(['CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'].map((app) => isCompanionApp(app as never))).toEqual([true, true, true, true, true, true]);
    expect([isCompanionApp('DUNCIT'), isCompanionApp(null), isCompanionApp(undefined)]).toEqual([false, false, false]);
  });
});

describe('Venue Studio signing', () => {
  const venue = (over: Record<string, unknown> = {}) =>
    member({ _id: 'ven1', app: 'VENUE', bundle_id: 'com.duncit.venuestudio', profile_uuid: 'U3', profile_name: 'Venue', profile_base64: withPush('VEN'), ...over });

  it('registers the Venue Studio bundle ID with the member capabilities and makes its profile on the member certificate', async () => {
    lookups(member(), null);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-venue');
    (createAppStoreProfile as jest.Mock).mockResolvedValue({ id: 'p7', uuid: 'U7', name: 'com duncit venuestudio App Store 1', contentBase64: withPush('V2') });
    (IosSigningModel.create as jest.Mock).mockImplementation(async (fields) => fields);

    const out = await companionIosSigningBundle('VENUE', 'ci@duncit.com');

    expect(ensureBundleId).toHaveBeenCalledWith('token', 'com.duncit.venuestudio');
    expect(ensureCapabilities).toHaveBeenCalledWith('token', 'bid-venue');
    expect(createAppStoreProfile).toHaveBeenCalledWith('token', 'bid-venue', 'cert1', expect.stringMatching(/^com duncit venuestudio App Store \d+$/));
    expect(IosSigningModel.findOne).toHaveBeenNthCalledWith(2, { app: 'VENUE', bundle_id: 'com.duncit.venuestudio', certificate_id: 'cert1' });
    expect(IosSigningModel.create).toHaveBeenCalledWith(expect.objectContaining({ app: 'VENUE', bundle_id: 'com.duncit.venuestudio', certificate_id: 'cert1' }));
    expect(out).toMatchObject({ bundle_id: 'com.duncit.venuestudio', profile_uuid: 'U7', profile_base64: withPush('V2'), p12_base64: 'P12DATA' });
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'venueIosSigningGenerated', {
      by: 'ci@duncit.com', bundle_id: 'com.duncit.venuestudio', certificate_serial: 'S1', profile_uuid: 'U7',
    });
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'iosSigningBundle', { by: 'ci@duncit.com', app: 'VENUE', certificate_serial: 'S1' });
  });

  it('keeps the Venue Studio profile that already fits, without calling Apple', async () => {
    lookups(member(), venue({ created_by: 'ops', created_at: new Date('2026-12-01T00:00:00Z') }));
    await expect(generateCompanionIosSigning('VENUE', 'ops')).resolves.toMatchObject({ id: 'ven1', bundle_id: 'com.duncit.venuestudio' });
    expect(ensureBundleId).not.toHaveBeenCalled();
    expect(ensureCapabilities).not.toHaveBeenCalled();
  });

  it('refuses when the Venue Studio bundle ID is not set', async () => {
    setEnv({ APP_STORE_CONNECT_VENUE_BUNDLE_ID: '' });
    await expect(companionIosSigningBundle('VENUE', 'ci')).rejects.toMatchObject({
      message: 'Add the Venue Studio bundle ID in Environment Variables → App Store Connect.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });

  it('refuses a Venue Studio bundle ID that is the member app’s', async () => {
    setEnv({ APP_STORE_CONNECT_VENUE_BUNDLE_ID: 'com.duncit.mobile' });
    await expect(companionIosSigningBundle('VENUE', 'ci')).rejects.toMatchObject({
      message: 'The Venue Studio bundle ID must be different from the member app’s bundle ID.',
    });
  });

  it('refuses a Venue Studio bundle ID that is the Duncit CRM app’s', async () => {
    setEnv({ APP_STORE_CONNECT_VENUE_BUNDLE_ID: 'com.duncit.crm' });
    await expect(companionIosSigningBundle('VENUE', 'ci')).rejects.toMatchObject({
      message: 'The Venue Studio bundle ID must be different from the Duncit CRM app’s bundle ID.',
    });
    expect(IosSigningModel.findOne).not.toHaveBeenCalled();
  });
});

describe('a new studio app’s signing', () => {
  it('makes the Host Studio profile on the member certificate, with the member capabilities, under its own name', async () => {
    lookups(member(), null);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-host');
    (createAppStoreProfile as jest.Mock).mockResolvedValue({ id: 'p8', uuid: 'U8', name: 'com duncit hoststudio App Store 1', contentBase64: withPush('HO') });
    (IosSigningModel.create as jest.Mock).mockImplementation(async (fields) => fields);

    const out = await companionIosSigningBundle('HOST', 'ci@duncit.com');

    expect(ensureBundleId).toHaveBeenCalledWith('token', 'com.duncit.hoststudio');
    expect(ensureCapabilities).toHaveBeenCalledWith('token', 'bid-host');
    expect(IosSigningModel.create).toHaveBeenCalledWith(expect.objectContaining({ app: 'HOST', bundle_id: 'com.duncit.hoststudio', certificate_id: 'cert1' }));
    expect(out).toMatchObject({ bundle_id: 'com.duncit.hoststudio', profile_uuid: 'U8', p12_base64: 'P12DATA' });
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'hostIosSigningGenerated', expect.objectContaining({ bundle_id: 'com.duncit.hoststudio' }));
  });

  it('makes the profile again when the one on the current certificate lacks push', async () => {
    const stale = member({ _id: 'club1', app: 'CLUB', bundle_id: 'com.duncit.clubstudio', profile_base64: Buffer.from('<key>get-task-allow</key>').toString('base64') });
    setEnv({ APP_STORE_CONNECT_CLUB_BUNDLE_ID: 'com.duncit.clubstudio' });
    lookups(member(), stale);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-club');
    (createAppStoreProfile as jest.Mock).mockResolvedValue({ id: 'p6', uuid: 'U6', name: 'com duncit clubstudio App Store 2', contentBase64: withPush('CL') });
    (IosSigningModel.create as jest.Mock).mockImplementation(async (fields) => fields);

    const out = await companionIosSigningBundle('CLUB', 'ci@duncit.com');

    expect(ensureCapabilities).toHaveBeenCalledWith('token', 'bid-club');
    expect(out).toMatchObject({ bundle_id: 'com.duncit.clubstudio', profile_uuid: 'U6', profile_base64: withPush('CL') });
  });

  it('refuses, and keeps nothing, when Apple makes the profile without push', async () => {
    setEnv({ APP_STORE_CONNECT_GIG_BUNDLE_ID: 'com.duncit.gigjobs' });
    lookups(member(), null);
    (ensureBundleId as jest.Mock).mockResolvedValue('bid-gig');
    (createAppStoreProfile as jest.Mock).mockResolvedValue({ id: 'p5', uuid: 'U5', name: 'com duncit gigjobs App Store 1', contentBase64: 'R0lH' });

    await expect(companionIosSigningBundle('GIG', 'ci')).rejects.toMatchObject({
      message: 'Apple made the Gig Jobs profile without push notifications. Run the build again in a few minutes.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(IosSigningModel.create).not.toHaveBeenCalled();
  });

  it('names the app in the refusal when its bundle ID is not set', async () => {
    await expect(companionIosSigningBundle('GIG', 'ci')).rejects.toMatchObject({
      message: 'Add the Gig Jobs bundle ID in Environment Variables → App Store Connect.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });

  it('refuses a studio bundle ID another studio app already uses', async () => {
    setEnv({ APP_STORE_CONNECT_CLUB_BUNDLE_ID: 'com.duncit.venuestudio' });
    await expect(companionIosSigningBundle('CLUB', 'ci')).rejects.toMatchObject({
      message: 'The Club Admin Studio bundle ID must be different from the Venue Studio app’s bundle ID.',
    });
    expect(IosSigningModel.findOne).not.toHaveBeenCalled();
  });
});
