import { outboundFetch } from '@utils/outboundFetch';
import { readPublicVisibility } from '../../mobileApp.visibility';

jest.mock('@utils/outboundFetch', () => ({
  outboundFetch: jest.fn(),
  describeFetchFailure: (err: unknown) => (err instanceof Error && err.message === 'dropped' ? 'Connection dropped' : null),
}));

const answer = (status: number, body?: unknown) =>
  (outboundFetch as jest.Mock).mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: body === undefined ? async () => Promise.reject(new Error('not json')) : async () => body,
  });

describe('Google Play', () => {
  it('reads a page that answers as public, and a 404 as not', async () => {
    answer(200);
    await expect(readPublicVisibility('ANDROID', 'com.duncit.crm')).resolves.toEqual({
      visible: 'YES',
      detail: 'Google Play shows a public page: https://play.google.com/store/apps/details?id=com.duncit.crm',
    });
    answer(404);
    await expect(readPublicVisibility('ANDROID', 'com.duncit.crm')).resolves.toMatchObject({ visible: 'NO' });
  });

  it('does not read anything else as private', async () => {
    answer(429);
    await expect(readPublicVisibility('ANDROID', 'com.x')).resolves.toEqual({ visible: 'UNKNOWN', detail: 'Google Play answered HTTP 429.' });
  });
});

describe('App Store', () => {
  it('reads the lookup’s count', async () => {
    answer(200, { resultCount: 1 });
    await expect(readPublicVisibility('IOS', 'com.duncit.crm')).resolves.toMatchObject({ visible: 'YES' });
    answer(200, { resultCount: 0 });
    await expect(readPublicVisibility('IOS', 'com.duncit.crm')).resolves.toMatchObject({ visible: 'NO' });
    expect((outboundFetch as jest.Mock).mock.calls[0][1]).toContain('bundleId=com.duncit.crm');
  });

  it('is unknown when the answer is an error, not JSON, or has no count', async () => {
    answer(503);
    await expect(readPublicVisibility('IOS', 'com.x')).resolves.toEqual({ visible: 'UNKNOWN', detail: 'The App Store answered HTTP 503.' });
    answer(200);
    await expect(readPublicVisibility('IOS', 'com.x')).resolves.toMatchObject({ visible: 'UNKNOWN' });
    answer(200, { resultCount: 'many' });
    await expect(readPublicVisibility('IOS', 'com.x')).resolves.toMatchObject({ visible: 'UNKNOWN' });
  });
});

describe('when nothing can be asked', () => {
  it('is unknown without an identifier, asking nobody', async () => {
    await expect(readPublicVisibility('IOS', '')).resolves.toEqual({ visible: 'UNKNOWN', detail: 'No identifier is set for this app.' });
    expect(outboundFetch).not.toHaveBeenCalled();
  });

  it('is unknown, with why, when the store could not be reached', async () => {
    (outboundFetch as jest.Mock).mockRejectedValueOnce(new Error('dropped'));
    await expect(readPublicVisibility('ANDROID', 'com.x')).resolves.toEqual({ visible: 'UNKNOWN', detail: 'Connection dropped' });
    (outboundFetch as jest.Mock).mockRejectedValueOnce(new Error('odd'));
    await expect(readPublicVisibility('ANDROID', 'com.x')).resolves.toEqual({ visible: 'UNKNOWN', detail: 'odd' });
    (outboundFetch as jest.Mock).mockRejectedValueOnce('plain');
    await expect(readPublicVisibility('ANDROID', 'com.x')).resolves.toEqual({ visible: 'UNKNOWN', detail: 'plain' });
  });
});
