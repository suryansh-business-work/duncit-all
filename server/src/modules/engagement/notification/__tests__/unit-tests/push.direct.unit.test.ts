jest.mock('../../push.fcm', () => ({ fcmSender: jest.fn() }));
jest.mock('../../push.apns', () => ({ apnsSender: jest.fn() }));
jest.mock('../../notification.model', () => ({ ExpoPushTokenModel: { deleteOne: jest.fn() } }));

import { ExpoPushTokenModel } from '../../notification.model';
import { apnsSender } from '../../push.apns';
import { sendDirect } from '../../push.direct';
import { fcmSender } from '../../push.fcm';

const fcm = fcmSender as jest.Mock;
const apns = apnsSender as jest.Mock;
const deleteOne = ExpoPushTokenModel.deleteOne as jest.Mock;
const note = { title: 'Hi', body: 'There', data: {} };

const android = { token: 'expo-a', device_token: 'fcm-a', platform: 'android' };
const ios = { token: 'expo-i', device_token: 'apns-i', platform: 'IOS' };
const expoOnly = { token: 'expo-old', platform: 'android' };
const unknown = { token: 'expo-u', device_token: 'x', platform: null };

beforeEach(() => {
  jest.clearAllMocks();
  fcm.mockResolvedValue(null);
  apns.mockResolvedValue(null);
});

describe('sendDirect', () => {
  it('sends each platform by its own service and leaves the rest to Expo, in order', async () => {
    const viaFcm = jest.fn().mockResolvedValue(['ok']);
    const viaApns = jest.fn().mockResolvedValue(['failed']);
    fcm.mockResolvedValue(viaFcm);
    apns.mockResolvedValue(viaApns);

    await expect(sendDirect([expoOnly, ios, unknown, android], note)).resolves.toEqual([undefined, false, undefined, true]);
    expect(viaFcm).toHaveBeenCalledWith([android], note);
    expect(viaApns).toHaveBeenCalledWith([ios], note);
    expect(deleteOne).not.toHaveBeenCalled();
  });

  it('leaves a phone to Expo while its credential is not configured', async () => {
    await expect(sendDirect([android, ios], note)).resolves.toEqual([undefined, undefined]);
  });

  it('leaves a phone to Expo when its credential cannot be read, and still sends the others', async () => {
    fcm.mockRejectedValue(new Error('env store down'));
    apns.mockResolvedValue(jest.fn().mockResolvedValue(['ok']));
    await expect(sendDirect([android, ios], note)).resolves.toEqual([undefined, true]);
  });

  it('reads no credential when no phone has a device token', async () => {
    await sendDirect([expoOnly], note);
    expect(fcm).not.toHaveBeenCalled();
    expect(apns).not.toHaveBeenCalled();
  });

  it('forgets a dead token, and a failure to forget it changes nothing else', async () => {
    fcm.mockResolvedValue(jest.fn().mockResolvedValue(['gone', 'ok']));
    deleteOne.mockRejectedValueOnce(new Error('db down'));
    const second = { token: 'expo-b', device_token: 'fcm-b', platform: 'ANDROID' };

    await expect(sendDirect([android, second], note)).resolves.toEqual([false, true]);
    expect(deleteOne).toHaveBeenCalledWith({ token: 'expo-a' });
    expect(deleteOne).toHaveBeenCalledTimes(1);
  });
});
