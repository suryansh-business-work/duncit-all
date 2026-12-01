import type { Types } from 'mongoose';
import { ExpoPushTokenModel, PushSubscriptionModel, UserNotificationModel, type IUserNotification } from '@modules/engagement/notification/notification.model';
import { AppCampaignModel, type AppCampaignDoc } from '../appCampaign.model';
import { AppRecipientModel, type AppRecipientDoc } from '../appCampaignRecipient.model';
import { launchAppCampaign, saveAppCampaign, type AppCampaignInput } from '../app.service';

/** What the app campaign suites share: campaigns to launch, devices to push to, and a push service that keeps what it was given. */

type Id = { _id: Types.ObjectId };

export const OWNER = '64b7f0c2a1e4c9d3f0a1b2c9';

/** A notification about pods, to everybody on every device, unless it says otherwise. */
export const written = (over: Partial<AppCampaignInput> = {}): AppCampaignInput => ({
  channel: 'NOTIFICATION',
  name: 'Weekend pods',
  audience: { kind: 'ALL_USERS' },
  notification: { title: 'Pods this weekend', body: 'See what is on near you', link_url: '/pod-ideas' },
  ...over,
});

export const popup = (over: Partial<AppCampaignInput> = {}): AppCampaignInput =>
  written({ channel: 'POPUP', name: 'Diwali popup', notification: null, popup: { image_url: 'https://ik.imagekit.io/duncit/diwali.jpg', cta_label: 'See pods', cta_url: '/pod-ideas' }, ...over });

export const status = (over: Partial<AppCampaignInput> = {}): AppCampaignInput =>
  written({ channel: 'STATUS', name: 'Diwali status', notification: null, status: { media_url: 'https://ik.imagekit.io/duncit/diwali.mp4', media_type: 'VIDEO', caption: 'Happy Diwali', link_url: '/pod-ideas' }, ...over });

/** Save a campaign and hand it to the engine, now or for a time. */
export async function launch(input: AppCampaignInput, at: Date | null = null): Promise<string> {
  const id = await saveAppCampaign(input, OWNER);
  await launchAppCampaign(id, at);
  return id;
}

export const campaignOf = (campaign_id: string) => AppCampaignModel.findOne({ campaign_id }).orFail().lean<AppCampaignDoc>();
export const rowsOf = (campaign_id: string) => AppRecipientModel.find({ campaign_id }).sort({ name: 1, _id: 1 }).lean<AppRecipientDoc[]>();
export const inboxOf = (user: Id) => UserNotificationModel.find({ user_id: user._id }).lean<IUserNotification[]>();

/** The row a person has in a campaign that reaches them. */
export const rowOf = (campaign_id: string, user: Id) => AppRecipientModel.findOne({ campaign_id, slot: String(user._id) }).lean<AppRecipientDoc>();

export const phone = (user: Id, platform: string | null = 'android', token = `ExponentPushToken[${String(user._id)}-${platform}]`) =>
  ExpoPushTokenModel.create({ user_id: user._id, token, platform });

export const browser = (user: Id, endpoint = `https://push.test/${String(user._id)}`) =>
  PushSubscriptionModel.create({ user_id: user._id, endpoint, p256dh: 'key', auth: 'auth' });

export interface ExpoPush {
  to: string;
  title: string;
  body: string;
  data: { id: string; link: string; tag: string | null; campaign_id?: string };
}

type Receipt = { status: string; details?: { error?: string } } | null;

/** Expo, taking every push unless `answer` says otherwise; `pushed` is everything it was given. */
export function expo(answer: (push: ExpoPush) => Receipt = () => ({ status: 'ok' })) {
  const pushed: ExpoPush[] = [];
  const before = global.fetch;
  const fetch = jest.fn(async (_url: string, init: { body: string }) => {
    const chunk = JSON.parse(init.body) as ExpoPush[];
    pushed.push(...chunk);
    return { json: async () => ({ data: chunk.map(answer) }) };
  });
  global.fetch = fetch as never;
  return {
    pushed,
    fetch,
    restore: () => {
      global.fetch = before;
    },
  };
}
