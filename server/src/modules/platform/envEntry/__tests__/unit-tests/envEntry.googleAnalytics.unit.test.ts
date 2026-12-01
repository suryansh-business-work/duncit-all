import { probeGoogleAnalytics } from '@modules/platform/googleAnalytics/googleAnalytics.gateway';
import { googleAnalyticsConnection, isConnectionTestable, runEnvConnectionCheck } from '../../envEntry.connection';

jest.mock('@modules/platform/googleAnalytics/googleAnalytics.gateway', () => ({ probeGoogleAnalytics: jest.fn() }));

const mockProbe = probeGoogleAnalytics as jest.Mock;
const EMAIL = 'analytics@duncit.iam.gserviceaccount.com';

/** The entry's fields, read the way the connection test reads them. */
const entry = (fields: Record<string, string>) => (name: string) => fields[name] ?? '';
const KEY = entry({ service_account_json: '{"type":"service_account"}' });

describe('googleAnalyticsConnection', () => {
  it('asks for the key before trying anything', async () => {
    await expect(googleAnalyticsConnection(entry({}))).resolves.toEqual({
      ok: false,
      message: 'The service account key is required',
      details: [],
    });
    expect(mockProbe).not.toHaveBeenCalled();
  });

  it('lists every website the account can read', async () => {
    mockProbe.mockResolvedValue({
      email: EMAIL,
      streams: [
        { property: 'properties/1', propertyName: 'duncit.com', measurementId: 'G-MAIN123456' },
        { property: 'properties/2', propertyName: 'Pet Store', measurementId: 'G-ECOMM12345' },
      ],
    });
    await expect(googleAnalyticsConnection(KEY)).resolves.toEqual({
      ok: true,
      message: `Connected to Google Analytics as ${EMAIL}`,
      details: ['duncit.com: G-MAIN123456', 'Pet Store: G-ECOMM12345'],
    });
    expect(mockProbe).toHaveBeenCalledWith('{"type":"service_account"}');
  });

  it('does not pass a key that signs in but was added to no property', async () => {
    mockProbe.mockResolvedValue({ email: EMAIL, streams: [] });
    const result = await googleAnalyticsConnection(KEY);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('can read no Google Analytics website');
    expect(result.details[0]).toContain(`add ${EMAIL} as a Viewer`);
  });

  it.each([
    [new Error('Google Analytics refused the request (HTTP 403): Data API disabled'), 'Google Analytics refused the request (HTTP 403): Data API disabled'],
    ['socket hang up', 'socket hang up'],
  ])('repeats why it failed: %p', async (failure, message) => {
    mockProbe.mockRejectedValue(failure);
    const result = await googleAnalyticsConnection(KEY);
    expect(result).toMatchObject({ ok: false, message });
    expect(result.details[0]).toContain('Google Analytics Admin API and the Google Analytics Data API');
  });

  it('is the check behind the category’s Test connection button', async () => {
    mockProbe.mockResolvedValue({ email: EMAIL, streams: [] });
    expect(isConnectionTestable('GOOGLE_ANALYTICS')).toBe(true);
    await expect(runEnvConnectionCheck('GOOGLE_ANALYTICS', KEY)).resolves.toMatchObject({ ok: false });
    expect(mockProbe).toHaveBeenCalledTimes(1);
  });
});
