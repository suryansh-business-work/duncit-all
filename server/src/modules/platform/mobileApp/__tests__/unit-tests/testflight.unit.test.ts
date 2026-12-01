import { logs } from '@observability/log';
import { asc, findApp } from '@modules/platform/appBuild/appStoreConnect.gateway';
import { readAscConfig, requireAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { recordMobileAudit } from '../../mobileApp.audit';
import { addTestFlightBuildToGroup, disableTestFlightPublicLink, testFlight } from '../../testflight';

jest.mock('@modules/platform/appBuild/appStoreConnect.gateway', () => ({
  asc: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
  ascToken: jest.fn(() => 'token'),
  findApp: jest.fn(),
}));
jest.mock('@modules/platform/appBuild/iosSigning.service', () => ({ readAscConfig: jest.fn(), requireAscConfig: jest.fn() }));
jest.mock('../../mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn() } } }));

const BUILDS = {
  data: [
    {
      id: 'b1',
      attributes: { version: '45', processingState: 'VALID', expired: false, uploadedDate: '2026-11-01T00:00:00Z', expirationDate: '2027-01-30T00:00:00Z' },
      relationships: { preReleaseVersion: { data: { id: 'v1' } }, buildBetaDetail: { data: { id: 'd1' } } },
    },
    { id: 'b2', attributes: { version: '44', processingState: 'PROCESSING' } },
    { id: 'b3', attributes: { version: '43', processingState: 'VALID', expired: true } },
    { id: 'b4' },
  ],
  included: [
    { type: 'preReleaseVersions', id: 'v1', attributes: { version: '1.2.0' } },
    { type: 'buildBetaDetails', id: 'd1', attributes: { internalBuildState: 'IN_BETA_TESTING', externalBuildState: 'READY_FOR_BETA_SUBMISSION' } },
    { type: 'other', id: 'x' },
  ],
};
const GROUPS = {
  data: [
    { id: 'g1', attributes: { name: 'Staff', isInternalGroup: true } },
    { id: 'g2', attributes: { name: 'Friends', isInternalGroup: false, publicLinkEnabled: true } },
    { id: 'g3' },
  ],
};

beforeEach(() => {
  (readAscConfig as jest.Mock).mockResolvedValue({ creds: {}, bundleId: 'com.duncit.crm' });
  (requireAscConfig as jest.Mock).mockResolvedValue({ creds: {}, bundleId: 'com.duncit.crm' });
  (findApp as jest.Mock).mockResolvedValue({ id: 'app-1', name: 'Duncit CRM' });
  (asc.get as jest.Mock).mockImplementation(async (_t: string, path: string) => (path.startsWith('/builds') ? BUILDS : GROUPS));
});

describe('testFlight', () => {
  it('shows Apple’s builds with their version and tester states', async () => {
    const page = await testFlight('CRM');
    expect(page).toMatchObject({ app: 'CRM', configured: true, error: '' });
    expect(page.builds[0]).toEqual({
      id: 'b1', version: '1.2.0', build_number: '45', processing_state: 'VALID', internal_state: 'IN_BETA_TESTING', external_state: 'READY_FOR_BETA_SUBMISSION',
      expired: false, uploaded_at: '2026-11-01T00:00:00Z', expires_at: '2027-01-30T00:00:00Z',
    });
    expect(page.builds[3]).toMatchObject({ id: 'b4', version: '', build_number: '', uploaded_at: null, expires_at: null });
    expect(requireAscConfig).toHaveBeenCalledWith('CRM');
  });

  it('allows external groups for the public application only', async () => {
    const crm = await testFlight('CRM');
    expect(crm.groups.map((g) => [g.id, g.allowed, g.public_link_enabled])).toEqual([['g1', true, false], ['g2', false, true], ['g3', false, false]]);
    const member = await testFlight('DUNCIT');
    expect(member.groups.every((g) => g.allowed)).toBe(true);
  });

  it('answers empty when the application is not connected, and with the reason when Apple refuses', async () => {
    (readAscConfig as jest.Mock).mockResolvedValueOnce(null);
    await expect(testFlight('CRM')).resolves.toMatchObject({ configured: false, builds: [], groups: [], error: '' });
    (asc.get as jest.Mock).mockRejectedValue(new Error('HTTP 403'));
    await expect(testFlight('CRM')).resolves.toMatchObject({ configured: true, builds: [], error: 'HTTP 403' });
    (asc.get as jest.Mock).mockRejectedValue('odd');
    await expect(testFlight('CRM')).resolves.toMatchObject({ error: 'odd' });
    expect(logs.server.error).toHaveBeenCalledWith('mobileApp', 'testFlight', expect.objectContaining({ app: 'CRM' }));
  });

  it('names the fix when App Store Connect has no such application, and reads an empty answer as nothing', async () => {
    (findApp as jest.Mock).mockResolvedValueOnce(null);
    await expect(testFlight('CRM')).resolves.toMatchObject({ error: expect.stringContaining('No App Store Connect app uses com.duncit.crm yet') });
    (asc.get as jest.Mock).mockResolvedValue({});
    await expect(testFlight('CRM')).resolves.toMatchObject({ builds: [], groups: [] });
  });
});

describe('giving a build to a group', () => {
  it('gives a processed build to an internal group, and records it', async () => {
    await addTestFlightBuildToGroup('CRM', 'b1', 'g1', 'ops@duncit.com');
    expect(asc.post).toHaveBeenCalledWith('token', '/betaGroups/g1/relationships/builds', [{ type: 'builds', id: 'b1' }]);
    expect(recordMobileAudit).toHaveBeenCalledWith(expect.objectContaining({ app: 'CRM', action: 'TESTING_CHANGED', summary: '1.2.0 (45) → Staff' }));
  });

  it('refuses an external group for Duncit CRM, and allows it for the public application', async () => {
    await expect(addTestFlightBuildToGroup('CRM', 'b1', 'g2', 'ops')).rejects.toThrow('“Friends” is an external group');
    expect(asc.post).not.toHaveBeenCalled();
    await addTestFlightBuildToGroup('DUNCIT', 'b1', 'g2', 'ops');
    expect(asc.post).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another application’s group', 'b1', 'gX', 'That tester group is not one of this application’s.'],
    ['another application’s build', 'bX', 'g1', 'That build is not one of this application’s.'],
    ['a build still processing', 'b2', 'g1', 'Only a processed build'],
    ['an expired build', 'b3', 'g1', 'Only a processed build'],
  ])('refuses %s', async (_what, buildId, groupId, message) => {
    await expect(addTestFlightBuildToGroup('CRM', buildId, groupId, 'ops')).rejects.toThrow(message);
    expect(asc.post).not.toHaveBeenCalled();
  });
});

describe('a public invitation link', () => {
  it('can be turned off, and there is no way to turn one on', async () => {
    await disableTestFlightPublicLink('CRM', 'g2', 'ops@duncit.com');
    expect(asc.patch).toHaveBeenCalledWith('token', '/betaGroups/g2', { type: 'betaGroups', id: 'g2', attributes: { publicLinkEnabled: false } });
    expect(recordMobileAudit).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Public link off: Friends' }));
    await expect(disableTestFlightPublicLink('CRM', 'gX', 'ops')).rejects.toThrow('not one of this application’s');
  });
});
