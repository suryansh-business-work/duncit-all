/**
 * Which property a website's insights are read from, against a real database:
 * the tag it loads, the key in Environment Variables, and the property Google
 * says that tag reports to. Google itself is mocked.
 */
jest.mock('@utils/googleServiceAccount', () => {
  const actual = jest.requireActual('@utils/googleServiceAccount');
  return { ...actual, parseServiceAccount: jest.fn(actual.parseServiceAccount), serviceAccountToken: jest.fn() };
});
jest.mock('../../googleAnalytics.gateway', () => ({
  ...jest.requireActual('../../googleAnalytics.gateway'),
  listWebStreams: jest.fn(),
  runReports: jest.fn(),
  activeUsersNow: jest.fn(),
}));

import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { parseServiceAccount, serviceAccountToken } from '@utils/googleServiceAccount';
import { activeUsersNow, GA_SCOPE, listWebStreams, runReports } from '../../googleAnalytics.gateway';
import { googleAnalyticsService } from '../../googleAnalytics.service';
import { gaActiveNow, gaPropertyOf, gaReports, readGaCredentials } from '../../googleAnalytics.source';

const tokenMock = serviceAccountToken as jest.Mock;
const streamsMock = listWebStreams as jest.Mock;

const stream = (measurementId: string, property = 'properties/11') => ({ property, propertyName: 'duncit.com', measurementId });

/** Every answer is kept per key, so each test signs in with a key of its own. */
let counter = 0;
async function saveKey(): Promise<string> {
  counter += 1;
  const email = `ga-${counter}@x.test`;
  await saveRaw(JSON.stringify({ client_email: email, private_key: `pem-${counter}` }));
  return email;
}
const saveRaw = (service_account_json: string) =>
  EnvEntryModel.create({ name: 'GA', category: 'GOOGLE_ANALYTICS', config: { service_account_json }, is_default: true, is_active: true });
const tag = (id = 'G-MAIN123456') => googleAnalyticsService.save({ site: 'MAIN', measurement_id: id, enabled: false }, 'u1');

beforeEach(() => {
  tokenMock.mockResolvedValue('tok');
  streamsMock.mockResolvedValue([stream('G-OTHER12345', 'properties/99'), stream('G-MAIN123456')]);
});

describe('readGaCredentials', () => {
  it('has no account and no problem while no key is saved', async () => {
    await expect(readGaCredentials()).resolves.toEqual({ account: null, problem: '' });
  });

  it('is the account of a saved key', async () => {
    const email = await saveKey();
    await expect(readGaCredentials()).resolves.toMatchObject({ account: { client_email: email }, problem: '' });
  });

  it('says why a saved key cannot be used', async () => {
    await saveRaw('{"type":"service_account"}');
    const { account, problem } = await readGaCredentials();
    expect(account).toBeNull();
    expect(problem).toContain('no client_email or private_key');
  });

  it('repeats a failure that is not an Error as text', async () => {
    await saveKey();
    (parseServiceAccount as jest.Mock).mockImplementationOnce(() => {
      throw 'unreadable';
    });
    await expect(readGaCredentials()).resolves.toEqual({ account: null, problem: 'unreadable' });
  });
});

describe('gaPropertyOf', () => {
  it('is the property of the website’s own tag, even with the tag switched off', async () => {
    const email = await saveKey();
    await tag();
    await expect(gaPropertyOf('MAIN')).resolves.toEqual({ token: 'tok', property: 'properties/11' });
    expect(tokenMock).toHaveBeenCalledWith(expect.objectContaining({ client_email: email }), GA_SCOPE);
  });

  it('signs in and lists the websites once for a while', async () => {
    await saveKey();
    await tag();
    await gaPropertyOf('MAIN');
    await gaPropertyOf('MAIN');
    expect(tokenMock).toHaveBeenCalledTimes(1);
    expect(streamsMock).toHaveBeenCalledTimes(1);
  });

  it('asks for a tag first, without asking Google anything', async () => {
    await saveKey();
    await expect(gaPropertyOf('ADS')).rejects.toMatchObject({
      message: expect.stringContaining('no Google Analytics tag yet'),
      extensions: { code: 'FAILED_PRECONDITION' },
    });
    expect(tokenMock).not.toHaveBeenCalled();
  });

  it('asks for the key, and repeats what is wrong with one that cannot be read', async () => {
    await tag();
    await expect(gaPropertyOf('MAIN')).rejects.toThrow('Google Analytics is not connected');
    await saveRaw('not json');
    await expect(gaPropertyOf('MAIN')).rejects.toThrow('not valid JSON');
    expect(tokenMock).not.toHaveBeenCalled();
  });

  it('looks again once for a property that was only just shared', async () => {
    await saveKey();
    await tag();
    streamsMock.mockResolvedValueOnce([]).mockResolvedValueOnce([stream('G-MAIN123456')]);
    await expect(gaPropertyOf('MAIN')).resolves.toMatchObject({ property: 'properties/11' });
    expect(streamsMock).toHaveBeenCalledTimes(2);
  });

  it('names the account to add when its property is not shared with it', async () => {
    const email = await saveKey();
    await tag('G-NOTSHARED1');
    await expect(gaPropertyOf('MAIN')).rejects.toThrow(`${email} cannot read the Google Analytics property of G-NOTSHARED1`);
  });
});

describe('the reports', () => {
  const source = { token: 'tok', property: 'properties/501' };
  const asked = [{ ranges: [{ name: 'current', from: '2026-11-01', to: '2026-11-30' }], metrics: ['sessions'] }];

  it('are asked once per property and period, and again for another', async () => {
    (runReports as jest.Mock).mockResolvedValue([[{ keys: [], values: [3] }]]);
    await expect(gaReports(source, asked)).resolves.toEqual([[{ keys: [], values: [3] }]]);
    await gaReports(source, asked);
    expect(runReports).toHaveBeenCalledTimes(1);
    await gaReports(source, [{ ...asked[0], metrics: ['activeUsers'] }]);
    await gaReports({ ...source, property: 'properties/502' }, asked);
    expect(runReports).toHaveBeenCalledTimes(3);
  });

  it('read who is there now from the same property', async () => {
    (activeUsersNow as jest.Mock).mockResolvedValue(4);
    await expect(gaActiveNow(source)).resolves.toBe(4);
    expect(activeUsersNow).toHaveBeenCalledWith('tok', 'properties/501');
  });
});
