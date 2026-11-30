import crypto from 'node:crypto';
import { z } from 'zod';
import { NotificationModel } from '@modules/engagement/notification/notification.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { bad, flag, line, notFound } from '../campaign.input';
import { CAMPAIGN_LIMITS } from '../campaign.limits';
import { audienceSnapshot, cleanAudience, type AudienceInput } from '../campaignAudience';
import { INTERRUPTED, refreshCounts } from '../campaignEngine';
import { removeMessages } from '../campaignMessages';
import { campaignSettings } from '../campaignSettings.service';
import { CAMPAIGN_DEVICES, CAMPAIGN_ENGINE, DAY_MS, type AppChannel, type CampaignAudienceKind, type CampaignDevice } from '../campaign.types';
import { utmFor } from '../campaignUtm';
import type { AppReach } from '../reach/app.reach';
import { AppCampaignModel, type AppCampaignDoc } from './appCampaign.model';
import { AppRecipientModel } from './appCampaignRecipient.model';
import { assertNotification, assertSays, contentOf, notificationOf, parse, type ContentInput } from './app.content';
import { appEngine } from './app.engine';
import { endLive } from './app.live';
import { audienceOf, planApp, storedAudience } from './app.plan';

/** Writing, launching and trying out an app campaign. Sending or showing it is app.engine.ts. */

export interface AppCampaignInput extends ContentInput {
  id?: string | null;
  channel: AppChannel;
  name: string;
  description?: string | null;
  audience?: AudienceInput | null;
  devices?: CampaignDevice[] | null;
  ends_at?: string | null;
  open_ended?: boolean | null;
  ignore_quiet?: boolean | null;
}

const draftSchema = z.object({
  name: z.string().trim().min(CAMPAIGN_LIMITS.nameMin).max(CAMPAIGN_LIMITS.nameMax),
  description: line(CAMPAIGN_LIMITS.descriptionMax),
  ignore_quiet: flag(false),
  open_ended: flag(false),
});

const AUDIENCES: readonly CampaignAudienceKind[] = ['LIST', 'ALL_USERS'];

async function devicesOf(asked: readonly CampaignDevice[] | null | undefined): Promise<CampaignDevice[]> {
  const wanted = asked?.length ? asked : (await campaignSettings()).app_devices;
  const devices = CAMPAIGN_DEVICES.filter((device) => wanted.includes(device));
  if (devices.length === 0) throw bad('Pick at least one device', 'devices');
  return devices;
}

/** When something that is shown stops; a notification is sent and that is all. */
function endOf({ channel, ends_at }: AppCampaignInput, open_ended: boolean): Date | null {
  if (channel === 'NOTIFICATION' || open_ended || !ends_at) return null;
  const at = new Date(ends_at);
  if (Number.isNaN(at.getTime())) throw bad('Pick when it stops being shown', 'ends_at');
  if (at.getTime() <= Date.now()) throw bad('That end has passed. Pick a later one.', 'ends_at');
  return at;
}

/** The document behind a saved campaign. */
async function toFields(input: AppCampaignInput) {
  const draft = parse(draftSchema, input);
  const audience = cleanAudience(input.audience, AUDIENCES);
  return {
    ...draft,
    channel: input.channel,
    audience: storedAudience(audience),
    audience_list_id: audience.list_id,
    exclude_list_ids: audience.exclude_list_ids,
    devices: await devicesOf(input.devices),
    content: contentOf(input.channel, input),
    ends_at: endOf(input, draft.open_ended),
  };
}

export async function appCampaignById(campaignId: string, channel?: AppChannel): Promise<AppCampaignDoc> {
  const doc = await AppCampaignModel.findOne({ campaign_id: campaignId, ...(channel ? { channel } : {}) }).lean<AppCampaignDoc>();
  if (!doc) throw notFound();
  return doc;
}

const EDITABLE = ['DRAFT', 'SCHEDULED'] as const;

/** Save what was written. A campaign can be changed until it starts going out. */
export async function saveAppCampaign(input: AppCampaignInput, userId: string | null): Promise<string> {
  const fields = await toFields(input);
  if (!input.id) {
    const created = await AppCampaignModel.create({ ...fields, campaign_id: crypto.randomUUID(), status: 'DRAFT', created_by: userId });
    return created.campaign_id;
  }
  const saved = await AppCampaignModel.updateOne(
    { campaign_id: input.id, channel: input.channel, status: { $in: EDITABLE } },
    { $set: { ...fields, status: 'DRAFT', scheduled_at: null } }
  );
  if (saved.matchedCount === 0) {
    await appCampaignById(input.id, input.channel);
    throw bad('That campaign has started and cannot be changed');
  }
  return input.id;
}

/** Refused when it would reach nobody, so it is said before and not after. */
function assertReaches({ send, skip, accounts }: AppReach): void {
  if (send.length > 0) return;
  if (skip.length === 0) throw bad('There is nobody in this audience', 'audience');
  if (accounts === 0) throw bad('Nobody in this audience has a Duncit account, and an app campaign only reaches accounts', 'audience');
  throw bad('Nobody in this audience can be reached in the app. Check the devices, and the lists that are left out.', 'audience');
}

/** When it ends, once it is known when it starts: the settings' number of days unless it says otherwise. */
async function endsFor({ channel, open_ended, ends_at }: AppCampaignDoc, start: Date): Promise<Date | null> {
  if (channel === 'NOTIFICATION' || open_ended) return null;
  if (!ends_at) return new Date(start.getTime() + (await campaignSettings()).popup_days * DAY_MS);
  if (ends_at <= start) throw bad('It has to end after it starts', 'ends_at');
  return ends_at;
}

/** Hand a campaign to the engine, now or for a time. Nothing is sent or shown here. */
export async function launchAppCampaign(campaignId: string, at: Date | null): Promise<void> {
  const doc = await appCampaignById(campaignId);
  const now = new Date();
  const later = at !== null && at > now;
  assertSays(doc);
  const ends_at = await endsFor(doc, later ? at : now);
  assertReaches(await planApp(doc));
  const launched = await AppCampaignModel.updateOne(
    { _id: doc._id, status: { $in: EDITABLE } },
    {
      $set: {
        engine: CAMPAIGN_ENGINE,
        error: null,
        prepared_at: null,
        hold_until: null,
        hold_reason: '',
        audience_snapshot: await audienceSnapshot(audienceOf(doc)),
        utm: (await campaignSettings()).utm_enabled ? utmFor(doc.channel, doc.name, doc.campaign_id) : null,
        ends_at,
        status: later ? 'SCHEDULED' : 'SENDING',
        scheduled_at: later ? at : null,
        started_at: later ? null : now,
      },
    }
  );
  if (launched.matchedCount === 0) throw bad('That campaign has already started');
}

/** Try the people it failed to reach again. Whoever may already have it is left alone. */
export async function retryNotification(campaignId: string): Promise<void> {
  const { modifiedCount } = await AppRecipientModel.updateMany(
    { campaign_id: campaignId, status: 'FAILED', reason: { $ne: INTERRUPTED } },
    { $set: { status: 'PENDING', reason: '', claimed_at: null, claim: '' } }
  );
  if (modifiedCount === 0) throw bad('There is nobody left to try again');
  await refreshCounts(appEngine, campaignId);
  await AppCampaignModel.updateOne({ campaign_id: campaignId }, { $set: { status: 'SENDING', error: null, started_at: new Date(), sent_at: null } });
}

/** Stop showing a popup or a status before its time. */
export async function endAppCampaign(campaignId: string): Promise<void> {
  await appCampaignById(campaignId);
  if (!(await endLive(campaignId))) throw bad('Only a campaign that is being shown can be ended');
}

/** Delete one that reached nobody, and the notification that was written for it. */
export async function removeAppCampaign(campaignId: string): Promise<void> {
  await removeMessages(appEngine, campaignId);
  await NotificationModel.deleteOne({ campaign_id: campaignId });
}

/** Send what was written to whoever asked to see it first, and to nobody else. It is not the campaign: nothing is tracked or counted. */
export async function sendAppTest(input: ContentInput['notification'], userId: string): Promise<boolean> {
  const notification = notificationOf(input);
  assertNotification(notification);
  await notificationService.create({ ...notification, title: `[Test] ${notification.title}`, scope: 'USER', target_user_ids: [userId] });
  return true;
}
