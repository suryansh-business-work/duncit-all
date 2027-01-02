import { logs } from '@observability/log';
import { ExpoPushTokenModel } from './notification.model';
import { apnsSender } from './push.apns';
import { fcmSender } from './push.fcm';
import type { DeviceNote, DevicePhone, DirectSender } from './push.note';

const SENDERS: Readonly<Record<string, () => Promise<DirectSender | null>>> = {
  ANDROID: fcmSender,
  IOS: apnsSender,
};

/** A credential that cannot be read leaves its phones to Expo: nothing has been sent to them yet. */
async function usable(load: () => Promise<DirectSender | null>): Promise<DirectSender | null> {
  try {
    return await load();
  } catch (error) {
    logs.server.error('notification', 'pushCredential', { error, msg: 'push credential could not be read' });
    return null;
  }
}

/** A dead token is not tried again. Failing to forget one must not undo the pushes that were sent. */
async function forgetPhone(phone: DevicePhone): Promise<void> {
  try {
    await ExpoPushTokenModel.deleteOne({ token: phone.token });
  } catch (error) {
    logs.server.warn('notification', 'forgetDevice', { error });
  }
}

/**
 * Sends to every phone our own FCM or APNs credential covers. Per phone: whether
 * it was taken, or undefined when it is not ours to send (no device token, an
 * unknown platform, or that credential is not configured) and Expo should.
 */
export async function sendDirect(phones: readonly DevicePhone[], note: DeviceNote): Promise<(boolean | undefined)[]> {
  const taken: (boolean | undefined)[] = phones.map(() => undefined);
  await Promise.all(
    Object.entries(SENDERS).map(async ([platform, load]) => {
      const mine = phones
        .map((phone, index) => ({ phone, index }))
        .filter(({ phone }) => phone.device_token && phone.platform?.toUpperCase() === platform);
      const send = mine.length > 0 ? await usable(load) : null;
      if (!send) return;
      const results = await send(mine.map(({ phone }) => phone), note);
      for (const [at, { phone, index }] of mine.entries()) {
        taken[index] = results[at] === 'ok';
        if (results[at] === 'gone') await forgetPhone(phone);
      }
    })
  );
  return taken;
}
