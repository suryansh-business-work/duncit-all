/**
 * Saving a phone's push token: it is stamped with the app the build says it is,
 * so a push about one app never lands on another app's phone.
 */
jest.mock('web-push', () => ({ __esModule: true, default: { sendNotification: jest.fn(), setVapidDetails: jest.fn(), generateVAPIDKeys: jest.fn() } }));
jest.mock('@modules/platform/mobileApp/installs/installIdentity', () => ({ installIdentity: jest.fn() }));
jest.mock('../../notification.service', () => ({ notificationService: { saveExpoPushToken: jest.fn(async () => true) } }));

import type { GraphQLContext } from '@context';
import { installIdentity } from '@modules/platform/mobileApp/installs/installIdentity';
import { notificationResolvers } from '../../notification.resolver';
import { notificationService } from '../../notification.service';

const req = { headers: { 'x-duncit-surface': 'NATIVE' } };
const ctx = { user: { id: 'u1', roles: ['USER'] }, req } as unknown as GraphQLContext;
const save = notificationResolvers.Mutation.saveExpoPushToken;

describe('saveExpoPushToken', () => {
  it('stamps the token with the app the request comes from', async () => {
    (installIdentity as jest.Mock).mockResolvedValueOnce({ app: 'VENUE', platform: 'ANDROID', version: '1.0.0' });
    await expect(save({}, { token: 'ExponentPushToken[a]', platform: 'android' }, ctx)).resolves.toBe(true);
    expect(installIdentity).toHaveBeenCalledWith(req);
    expect(notificationService.saveExpoPushToken).toHaveBeenCalledWith('u1', 'ExponentPushToken[a]', 'android', 'VENUE');
  });

  it('leaves the app unset when the request is not from a known build', async () => {
    (installIdentity as jest.Mock).mockResolvedValueOnce(null);
    await save({}, { token: 'ExponentPushToken[b]' }, ctx);
    expect(notificationService.saveExpoPushToken).toHaveBeenLastCalledWith('u1', 'ExponentPushToken[b]', null, null);
  });

  it('refuses a caller who is not signed in', async () => {
    await expect(save({}, { token: 'x' }, { user: null, req } as unknown as GraphQLContext)).rejects.toThrow();
  });
});
