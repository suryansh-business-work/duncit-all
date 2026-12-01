/**
 * Who a chat is with, asked of the network the chat is on: X by the person's
 * id, Facebook and Instagram through the Page. The outbound fetch is faked;
 * the address, the key and the mapped person are asserted.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@modules/crm/marketing/social/providers/meta.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/meta.messaging'),
  participantProfile: jest.fn(),
}));

import { outboundFetch } from '@utils/outboundFetch';
import { chatPerson } from '../../providers/messaging';
import { participantProfile } from '../../providers/meta.messaging';
import { xPerson } from '../../providers/x.messaging';
import type { SocialAccountHandle, SocialPlatform } from '../../social.types';

const mockFetch = outboundFetch as jest.Mock;
const mockMeta = participantProfile as jest.Mock;
const CREDS = { clientId: 'app', clientSecret: 'shh', redirectUri: 'https://api.duncit.test/cb', version: 'v23.0' };
const handle = (platform: SocialPlatform): SocialAccountHandle => ({ provider: 'X', platform, external_id: '42', handle: 'duncit', access_token: 'x-tok', refresh_token: '', meta: {} });
const answer = (body: unknown, status = 200) =>
  mockFetch.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body), headers: new Headers() });

beforeEach(() => {
  mockFetch.mockReset();
  mockMeta.mockReset();
});

describe('xPerson', () => {
  it('asks X for the person’s name, username and picture, as the account', async () => {
    answer({ data: { id: '7', name: 'Asha K', username: 'asha_k', profile_image_url: 'https://pbs.twimg.com/a_normal.jpg' } });
    await expect(xPerson(handle('X'), '7/8')).resolves.toEqual({ username: 'asha_k', name: 'Asha K', avatar_url: 'https://pbs.twimg.com/a_normal.jpg' });
    const [, url, init] = mockFetch.mock.calls[0];
    expect(new URL(url).pathname).toBe('/2/users/7%2F8');
    expect(new URL(url).searchParams.get('user.fields')).toBe('name,username,profile_image_url');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer x-tok' });
  });

  it('is blank where X says nothing', async () => {
    answer({ data: { id: '7' } });
    await expect(xPerson(handle('X'), '7')).resolves.toEqual({ username: '', name: '', avatar_url: '' });
    answer({ errors: [{ title: 'Not Found Error' }] });
    await expect(xPerson(handle('X'), '7')).resolves.toEqual({ username: '', name: '', avatar_url: '' });
  });

  it('passes X’s refusal on', async () => {
    answer({ title: 'Unauthorized' }, 401);
    await expect(xPerson(handle('X'), '7')).rejects.toMatchObject({ status: 401 });
  });
});

describe('chatPerson', () => {
  it('is X’s own for X, and nothing is asked of Meta', async () => {
    answer({ data: { id: '7', username: 'asha_k' } });
    await expect(chatPerson(handle('X'), '7', CREDS)).resolves.toMatchObject({ username: 'asha_k' });
    expect(mockMeta).not.toHaveBeenCalled();
  });

  it.each(['INSTAGRAM', 'FACEBOOK'] as const)('is the Page’s for %s, with the app’s version', async (platform) => {
    const person = { username: 'asha.k', name: 'Asha', avatar_url: 'https://cdn/a.jpg' };
    mockMeta.mockResolvedValueOnce(person);
    await expect(chatPerson(handle(platform), 'igsid-1', CREDS)).resolves.toBe(person);
    expect(mockMeta).toHaveBeenCalledWith(handle(platform), 'igsid-1', CREDS);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
