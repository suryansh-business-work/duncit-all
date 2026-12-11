import { Types } from 'mongoose';
import type { UserPlatform } from '@modules/access/user/user.activity';
import { emitNotifyForUsers } from './notification.events';
import { UserNotificationModel } from './notification.model';

/** What a campaign (or another sender that limits its devices) adds to the inbox rows it writes. */
export interface CampaignInbox {
  /** Left out by a sender that is not a campaign. */
  campaign_id?: string;
  /** The devices it is for; left out when it is for all of them. */
  devices?: readonly UserPlatform[];
}

/**
 * Put a notification in these people's inboxes and tell the screens they have
 * open. Somebody who already has it keeps theirs as it is.
 */
export async function writeInbox(
  notificationId: unknown,
  userIds: readonly string[],
  campaign?: CampaignInbox
): Promise<void> {
  if (userIds.length === 0) return;
  const ops = userIds.map((uid) => ({
    updateOne: {
      filter: { user_id: new Types.ObjectId(uid), notification_id: notificationId },
      update: {
        $setOnInsert: { user_id: new Types.ObjectId(uid), notification_id: notificationId, read_at: null, ...campaign },
      },
      upsert: true,
    },
  }));
  await UserNotificationModel.bulkWrite(ops as Parameters<typeof UserNotificationModel.bulkWrite>[0]);
  // Real-time SSE fan-out (no client polling required)
  emitNotifyForUsers([...userIds], { kind: 'new', notification_id: String(notificationId), unread_count: -1 });
}

/**
 * The rows of an inbox one device shows: all of them, except what a campaign sent
 * to other devices. A caller that does not say what it is on is shown only what
 * is for every device; undefined asks for the whole inbox.
 */
export const shownOn = (device: UserPlatform | null | undefined): Record<string, unknown> =>
  device === undefined ? {} : { devices: { $in: device ? [null, device] : [null] } };
