/**
 * Saving a phone's push token: it is stamped with the app the build says it is,
 * so a push about one app never lands on another app's phone.
 */
jest.mock('web-push', () => ({ __esModule: true, default: { sendNotification: jest.fn(), setVapidDetails: jest.fn(), generateVAPIDKeys: jest.fn() } }));
jest.mock('@modules/platform/mobileApp/installs/installIdentity', () => ({ installIdentity: jest.fn() }));
jest.mock('../../notification.service', () => ({ notificationService: { saveExpoPushToken: jest.fn(async () => true) } }));
jest.mock('../../push.liveActivity', () => ({ registerLiveActivity: jest.fn(async () => true) }));

import type { GraphQLContext } from '@context';
import { installIdentity } from '@modules/platform/mobileApp/installs/installIdentity';
import { notificationResolvers } from '../../notification.resolver';
import { notificationService } from '../../notification.service';
import { registerLiveActivity } from '../../push.liveActivity';

const req = { headers: { 'x-duncit-surface': 'NATIVE' } };
const ctx = { user: { id: 'u1', roles: ['USER'] }, req } as unknown as GraphQLContext;
const save = notificationResolvers.Mutation.saveExpoPushToken;

describe('saveExpoPushToken', () => {
  it('stamps the token with the app the request comes from', async () => {
    (installIdentity as jest.Mock).mockResolvedValueOnce({ app: 'VENUE', platform: 'ANDROID', version: '1.0.0' });
    await expect(save({}, { token: 'ExponentPushToken[a]', platform: 'android' }, ctx)).resolves.toBe(true);
    expect(installIdentity).toHaveBeenCalledWith(req);
    expect(notificationService.saveExpoPushToken).toHaveBeenCalledWith('u1', 'ExponentPushToken[a]', 'android', 'VENUE', false, null, null);
  });

  it('leaves the app unset when the request is not from a known build', async () => {
    (installIdentity as jest.Mock).mockResolvedValueOnce(null);
    await save({}, { token: 'ExponentPushToken[b]' }, ctx);
    expect(notificationService.saveExpoPushToken).toHaveBeenLastCalledWith('u1', 'ExponentPushToken[b]', null, null, false, null, null);
  });

  it('records that a build draws the live countdown', async () => {
    (installIdentity as jest.Mock).mockResolvedValueOnce(null);
    await save({}, { token: 'ExponentPushToken[c]', platform: 'android', countdown: true }, ctx);
    expect(notificationService.saveExpoPushToken).toHaveBeenLastCalledWith('u1', 'ExponentPushToken[c]', 'android', null, true, null, null);
  });

  it('passes on the phone’s own device token', async () => {
    (installIdentity as jest.Mock).mockResolvedValueOnce(null);
    await save({}, { token: 'ExponentPushToken[d]', platform: 'ios', deviceToken: 'apns-token' }, ctx);
    expect(notificationService.saveExpoPushToken).toHaveBeenLastCalledWith('u1', 'ExponentPushToken[d]', 'ios', null, false, 'apns-token', null);
  });

  it('passes on an iPhone’s push-to-start token', async () => {
    (installIdentity as jest.Mock).mockResolvedValueOnce(null);
    await save({}, { token: 'ExponentPushToken[e]', platform: 'ios', deviceToken: 'apns-token', liveStartToken: 'start-1' }, ctx);
    expect(notificationService.saveExpoPushToken).toHaveBeenLastCalledWith(
      'u1',
      'ExponentPushToken[e]',
      'ios',
      null,
      false,
      'apns-token',
      'start-1'
    );
  });

  it('refuses a caller who is not signed in', async () => {
    await expect(save({}, { token: 'x' }, { user: null, req } as unknown as GraphQLContext)).rejects.toThrow();
  });
});

describe('registerLiveActivity', () => {
  it('takes the card’s token without a sign-in: the ticket is the proof', async () => {
    const anonymous = { user: null, req } as unknown as GraphQLContext;
    const register = notificationResolvers.Mutation.registerLiveActivity;
    await expect(register({}, { ticket: 'ticket-1', activityToken: 'token-1' }, anonymous)).resolves.toBe(true);
    expect(registerLiveActivity).toHaveBeenCalledWith('ticket-1', 'token-1');
  });
});
