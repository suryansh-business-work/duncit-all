import type { Types } from 'mongoose';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
import { WaCommunicationModel, type WaCommSource, type WaCommStatus } from '@modules/platform/whatsapp/waCommunication.model';
import type { ClubWaDestination } from './clubWa.model';

/**
 * Posting one message into one WhatsApp group over OpenWA, and writing it to
 * the communication log whatever happens. Never throws for a gateway failure:
 * the caller reads `ok` and keeps the events for the next window.
 */

export interface GroupPost {
  destination: Pick<ClubWaDestination, 'account_key' | 'account_phone' | 'session_id' | 'group_jid' | 'group_name'>;
  text: string;
  /** Shown above the words when set (the pod banner). */
  image_url: string;
  club_id: Types.ObjectId | string;
  pod_id: Types.ObjectId | string | null;
  trigger: string;
  source: WaCommSource;
  initiated_by_id: string;
  initiated_by_name: string;
  event_count: number;
}

export interface PostResult {
  ok: boolean;
  communication_id: Types.ObjectId;
  error: string;
}

/** Why a destination cannot be posted to now, or null when its account is linked and connected. */
export async function accountProblem(accountKey: string): Promise<string | null> {
  const account = await WaConnectionModel.findOne({ key: accountKey }).select('status').lean<{ status?: string }>();
  if (!account) return 'ACCOUNT_REMOVED';
  return account.status === 'CONNECTED' ? null : 'ACCOUNT_DISCONNECTED';
}

const isHttpUrl = (value: string): boolean => /^https?:\/\//i.test(value);

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, 500);

export async function postToGroup(post: GroupPost, now = new Date()): Promise<PostResult> {
  const row = await WaCommunicationModel.create({
    provider: 'OPENWA',
    account_key: post.destination.account_key,
    account_phone: post.destination.account_phone,
    recipient_kind: 'GROUP',
    destination: post.destination.group_jid,
    destination_name: post.destination.group_name,
    club_id: post.club_id,
    pod_id: post.pod_id,
    text: post.text,
    media_url: isHttpUrl(post.image_url) ? post.image_url : '',
    source: post.source,
    trigger: post.trigger,
    initiated_by_id: post.initiated_by_id,
    initiated_by_name: post.initiated_by_name,
    status: 'SENDING',
    event_count: post.event_count,
    attempts: [{ at: now, status: 'SENDING', error: '' }],
  });
  const finish = async (status: WaCommStatus, extra: Record<string, unknown>) => {
    await WaCommunicationModel.updateOne({ _id: row._id }, { $set: { status, ...extra }, $push: { attempts: { at: new Date(), status, error: String(extra.error ?? '') } } });
  };
  try {
    const client = await gatewayClient();
    const { session_id, group_jid } = post.destination;
    const sent = isHttpUrl(post.image_url)
      ? await client.sendMedia(session_id, 'image', { chatId: group_jid, url: post.image_url, caption: post.text })
      : await client.sendText(session_id, group_jid, post.text);
    await finish('SENT', { provider_message_id: sent?.messageId ?? sent?.id ?? '', sent_at: new Date() });
    return { ok: true, communication_id: row._id, error: '' };
  } catch (error) {
    const reason = errorText(error);
    await finish('FAILED', { error: reason });
    return { ok: false, communication_id: row._id, error: reason };
  }
}

/** A row for something that was decided not to go out, so the log shows why nothing arrived. */
export async function recordNotSent(post: Omit<GroupPost, 'image_url'>, status: 'SUPPRESSED' | 'SKIPPED', reason: string): Promise<Types.ObjectId> {
  const row = await WaCommunicationModel.create({
    provider: 'OPENWA',
    account_key: post.destination.account_key,
    account_phone: post.destination.account_phone,
    recipient_kind: 'GROUP',
    destination: post.destination.group_jid,
    destination_name: post.destination.group_name,
    club_id: post.club_id,
    pod_id: post.pod_id,
    text: post.text,
    source: post.source,
    trigger: post.trigger,
    initiated_by_id: post.initiated_by_id,
    initiated_by_name: post.initiated_by_name,
    status,
    error: reason,
    event_count: post.event_count,
  });
  return row._id;
}
