import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { audienceListService } from '../../audienceList.service';
import { byHandOf } from '../campaignByHand';
import { isDuplicate } from '../campaignEngine';
import { accountsByIds, exclusionOf, type CampaignPerson, type IsExcluded } from '../campaignPeople';
import { MINUTE_MS } from '../campaign.types';
import { AppCampaignModel, type AppCampaignDoc } from './appCampaign.model';
import { AppRecipientModel, type AppRecipientDoc } from './appCampaignRecipient.model';
import { rowOf } from './app.plan';
import { noteShown, rowFor } from './app.tracking';
import { isFor, type Viewer } from './app.viewer';

/**
 * Who a live popup or status is shown to: the people it has a row for, on the
 * devices it was made for. Somebody who starts matching while it is live gets a
 * row when they open the app; a fixed list never gains anybody.
 */

type Live = Pick<AppCampaignDoc, 'campaign_id' | 'channel' | 'devices' | 'audience' | 'audience_list_id' | 'exclude_list_ids' | 'removed_people' | 'audience_snapshot'>;

const LIVE_FIELDS = 'campaign_id channel devices audience audience_list_id exclude_list_ids removed_people audience_snapshot.kind audience_snapshot.mode';

/** Whose lists leave out whom, kept for a moment: every app that opens asks. */
const EXCLUSION_MS = 5 * MINUTE_MS;
const EXCLUSIONS_MAX = 32;
const exclusions = new Map<string, { at: number; isExcluded: IsExcluded }>();

/** Between tests. */
export const forgetExclusions = (): void => exclusions.clear();

async function excludedFrom({ campaign_id, exclude_list_ids }: Live): Promise<IsExcluded> {
  const known = exclusions.get(campaign_id);
  if (known && Date.now() - known.at < EXCLUSION_MS) return known.isExcluded;
  const isExcluded = await exclusionOf(exclude_list_ids.map(String));
  if (exclusions.size >= EXCLUSIONS_MAX) exclusions.delete([...exclusions.keys()][0]);
  exclusions.set(campaign_id, { at: Date.now(), isExcluded });
  return isExcluded;
}

/** Whether a campaign takes people in as they open the app. A list of leads is looked through by the tick instead. */
const takesIn = ({ audience, audience_snapshot }: Live): boolean =>
  audience === 'ALL_USERS' || (audience_snapshot?.kind === 'IN_APP' && audience_snapshot.mode !== 'FIXED');

async function matches(campaign: Live, person: CampaignPerson, user_id: string): Promise<boolean> {
  if (!person.active || byHandOf(campaign).isRemoved(person)) return false;
  if (campaign.audience === 'AUDIENCE_LIST' && !(await audienceListService.matchesUser(String(campaign.audience_list_id), user_id))) return false;
  return !(await excludedFrom(campaign))(person);
}

/** Write down somebody new. Opening the app twice at once writes them down once. */
async function addRow(campaign: Live, person: CampaignPerson, user_id: string): Promise<void> {
  const { campaign_id } = campaign;
  const row = { ...rowOf(campaign, { person, address: user_id, name: person.name }), campaign_id, slot: user_id, status: 'SENT' as const, sent_at: new Date() };
  try {
    const { upsertedCount } = await AppRecipientModel.bulkWrite([{ updateOne: { filter: { campaign_id, slot: user_id }, update: { $setOnInsert: row }, upsert: true } }]);
    if (upsertedCount === 0) return;
  } catch (error) {
    if (isDuplicate(error)) return;
    throw error;
  }
  // Left out when it was prepared, and shown it now: they are no longer somebody it skipped.
  const { deletedCount } = await AppRecipientModel.collection.deleteMany({ campaign_id, user_id: row.user_id, status: 'SKIPPED' });
  await AppCampaignModel.collection.updateOne(
    { campaign_id },
    { $inc: { sent_count: 1, recipient_count: 1, skipped_count: -deletedCount, 'check.reachable': 1, 'check.total': deletedCount > 0 ? 0 : 1 } }
  );
}

/** Take in somebody whose own app asks; a caller that is none of the apps adds nobody. */
async function join(campaign: Live, { user_id, device }: Viewer): Promise<AppRecipientDoc | null> {
  if (!device || !takesIn(campaign)) return null;
  try {
    const [person] = await accountsByIds([new Types.ObjectId(user_id)]);
    if (!person || !(await matches(campaign, person, user_id))) return null;
    await addRow(campaign, person, user_id);
    return await rowFor(campaign.campaign_id, user_id);
  } catch (error) {
    // One campaign that cannot be worked out is not shown; the rest of the app still opens.
    logs.server.error('campaigns', 'appJoin', { error, campaign_id: campaign.campaign_id });
    return null;
  }
}

/** The campaigns, of these, that are shown to this member on this device now. */
export async function shownTo(campaignIds: readonly string[], viewer: Viewer): Promise<Set<string>> {
  const shown = new Set<string>();
  if (campaignIds.length === 0 || !Types.ObjectId.isValid(viewer.user_id)) return shown;
  const live = await AppCampaignModel.find({ campaign_id: { $in: [...campaignIds] }, status: 'LIVE' }).select(LIVE_FIELDS).lean<Live[]>();
  const here = live.filter((campaign) => isFor(campaign.devices, viewer.device));
  const rows = await AppRecipientModel.find({ campaign_id: { $in: here.map((campaign) => campaign.campaign_id) }, slot: viewer.user_id, status: 'SENT' }).lean<AppRecipientDoc[]>();
  const mine = new Map(rows.map((row) => [row.campaign_id, row]));
  await inSequence(here, async (campaign) => {
    const row = mine.get(campaign.campaign_id) ?? (await join(campaign, viewer));
    if (!row) return;
    if (viewer.device && !row.delivered_at) await noteShown(row, viewer);
    shown.add(campaign.campaign_id);
  });
  return shown;
}

export const isShownTo = async (campaignId: string, viewer: Viewer): Promise<boolean> => (await shownTo([campaignId], viewer)).has(campaignId);
