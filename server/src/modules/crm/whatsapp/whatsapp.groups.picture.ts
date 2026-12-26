import { setTimeout as sleep } from 'node:timers/promises';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import type { WaClient } from './whatsapp.client';

/**
 * A group's or community's picture, set and then read back. WhatsApp can accept a write and keep the old
 * picture, so a success answer alone is not proof that the picture changed.
 */

/** How often the picture is read back after a write. Mutable so tests can shorten it. */
export const waPictureTimings = { reads: 3, readGapMs: 2_000 };

/**
 * Which picture the group shows: the file name in its picture address, whose query (signature, expiry)
 * differs from read to read. '' for no picture, null when it could not be read.
 */
async function readPicture(client: WaClient, sessionId: string, groupJid: string): Promise<string | null> {
  try {
    const url = await client.profilePicture(sessionId, groupJid);
    if (!url) return '';
    const { pathname } = new URL(url);
    return pathname.slice(pathname.lastIndexOf('/') + 1);
  } catch (error) {
    logs.server.warn('crm.whatsapp', 'readGroupPicture', { error });
    return null;
  }
}

/** True once the group shows another picture; false when the reads never settle it; throws when it kept the old one. */
async function watchForChange(read: () => Promise<string | null>, before: string, readsLeft: number, keptOld: boolean): Promise<boolean> {
  const after = await read();
  if (after && after !== before) return true;
  const stillOld = keptOld || (before !== '' && after === before);
  if (readsLeft > 1) {
    await sleep(waPictureTimings.readGapMs);
    return watchForChange(read, before, readsLeft - 1, stillOld);
  }
  if (!stillOld) return false;
  throw new GraphQLError('WhatsApp accepted the picture, but the group still shows the previous one. If this is not already its picture, try again in a few minutes.', {
    extensions: { code: 'BAD_GATEWAY', reason: 'PICTURE_NOT_CHANGED' },
  });
}

/** Sets the picture. True when the change was seen on WhatsApp, false when it could not be read back. */
export async function setVerifiedGroupPicture(client: WaClient, sessionId: string, groupJid: string, url: string): Promise<boolean> {
  const read = () => readPicture(client, sessionId, groupJid);
  const before = await read();
  await client.setGroupPicture(sessionId, groupJid, url);
  return before === null ? false : watchForChange(read, before, waPictureTimings.reads, false);
}
