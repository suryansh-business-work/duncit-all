import { Types, type PipelineStage } from 'mongoose';
import { AppPopupSeenModel, AppPopupModel } from '@modules/engagement/appPopup/appPopup.model';
import { NotificationModel, UserNotificationModel } from '@modules/engagement/notification/notification.model';
import { OfficialStatusModel, OfficialStatusSeenModel } from '@modules/engagement/officialStatus/officialStatus.model';
import type { AppChannel } from '../campaign.types';
import type { RecipientRow } from '../campaignStore';

/**
 * What a member was shown outside any campaign: the notifications somebody in
 * the console sent them, the popups they closed and the statuses they watched.
 * All that was ever kept of those is when, so that is all these rows say. Their
 * ids are made from the records behind them, so one is the same row every time.
 */

/** How far back one person's inbox is looked through, and how much of each kind is shown. */
const LOOKED_THROUGH = 2_000;
const SHOWN = 200;

interface Past {
  _id: Types.ObjectId;
  item_id: Types.ObjectId;
  title: string;
  at: Date;
  seen_at: Date | null;
}

/** The stages that find the record behind each row and keep the ones no campaign made. */
const withItem = (from: string, localField: string, title: string, made: Record<string, unknown> = {}): PipelineStage[] => [
  { $lookup: { from, localField, foreignField: '_id', as: 'item' } },
  { $unwind: '$item' },
  { $match: { 'item.campaign_id': null, ...made } },
  { $limit: SHOWN },
  { $project: { item_id: '$item._id', title: `$item.${title}`, at: 1, seen_at: 1 } },
];

const rowOf = (channel: AppChannel, user_id: string, { _id, item_id, title, at, seen_at }: Past): RecipientRow => ({
  id: `${channel}:${String(_id)}`,
  campaign_id: `${channel}:${String(item_id)}`,
  channel,
  title,
  person_type: 'USER',
  person_id: user_id,
  name: '',
  address: '',
  status: 'SENT',
  reason_code: '',
  reason: '',
  sent_at: at,
  // A row of it is only ever written by their own app.
  delivered_at: seen_at,
  opened_at: seen_at,
  open_count: seen_at ? 1 : 0,
  clicked_at: null,
  click_count: 0,
  replied_at: null,
  dismissed_at: channel === 'POPUP' ? seen_at : null,
  unsubscribed_at: null,
  conversions: 0,
  revenue: 0,
  cost: 0,
  created_at: at,
});

/** Notifications a person sent, not the ones the platform raises by itself. */
function notifications(user_id: Types.ObjectId): Promise<Past[]> {
  return UserNotificationModel.aggregate<Past>([
    { $match: { user_id, campaign_id: null } },
    { $sort: { created_at: -1 } },
    { $limit: LOOKED_THROUGH },
    { $project: { notification_id: 1, at: '$created_at', seen_at: '$read_at' } },
    ...withItem(NotificationModel.collection.name, 'notification_id', 'title', { 'item.sent_by': { $ne: null } }),
  ]).exec();
}

const watched = (user_id: Types.ObjectId, field: string): PipelineStage[] => [
  { $match: { user_id } },
  { $sort: { seen_at: -1 } },
  { $limit: LOOKED_THROUGH },
  { $project: { [field]: 1, at: '$seen_at', seen_at: 1 } },
];

const popups = (user_id: Types.ObjectId): Promise<Past[]> =>
  AppPopupSeenModel.aggregate<Past>([...watched(user_id, 'popup_id'), ...withItem(AppPopupModel.collection.name, 'popup_id', 'name')]).exec();

const statuses = (user_id: Types.ObjectId): Promise<Past[]> =>
  OfficialStatusSeenModel.aggregate<Past>([...watched(user_id, 'status_doc_id'), ...withItem(OfficialStatusModel.collection.name, 'status_doc_id', 'title')]).exec();

/** Everything one account was shown that no campaign sent. */
export async function pastItemsOf(userId: string): Promise<RecipientRow[]> {
  const user = new Types.ObjectId(userId);
  const [sent, closed, seen] = await Promise.all([notifications(user), popups(user), statuses(user)]);
  return [
    ...sent.map((past) => rowOf('NOTIFICATION', userId, past)),
    ...closed.map((past) => rowOf('POPUP', userId, past)),
    ...seen.map((past) => rowOf('STATUS', userId, past)),
  ];
}
