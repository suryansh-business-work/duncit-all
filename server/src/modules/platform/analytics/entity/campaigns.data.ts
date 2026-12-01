import type { PipelineStage } from 'mongoose';
import { campaignRows } from '@modules/crm/marketing/campaigns/campaignService';
import { timeline } from '@modules/crm/marketing/campaigns/campaignEvent.service';
import { allStores } from '@modules/crm/marketing/campaigns/campaignStores';
import { CAMPAIGN_CHANNELS, CAMPAIGN_STATES, type CampaignState } from '@modules/crm/marketing/campaigns/campaign.types';
import type { CampaignRow } from '@modules/crm/marketing/campaigns/campaignStore';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { sumBy, tallyOf, type Tally } from './aggregates';

/**
 * What the Campaigns analytics page reads. A campaign is one row in the shape
 * Marketing › Campaigns shows every channel in, so its figures here and on the
 * campaign's own page are the same numbers.
 */

/** Campaigns that never started. The Campaigns dashboard leaves them out of its figures too. */
const NEVER_SENT: ReadonlySet<CampaignState> = new Set<CampaignState>(['DRAFT', 'SCHEDULED', 'CANCELLED']);
const WENT_OUT = CAMPAIGN_STATES.filter((state) => !NEVER_SENT.has(state));

export interface SentCampaign extends CampaignRow {
  started_at: Date;
}

const hasStarted = (row: CampaignRow): row is SentCampaign => row.started_at !== null;

/** Every campaign that started in either period, one row each, whichever its channel. */
export async function loadSentCampaigns(window: AnalyticsWindow): Promise<SentCampaign[]> {
  const rows = await campaignRows(CAMPAIGN_CHANNELS, {
    state: { $in: WENT_OUT },
    ...inEitherPeriod('started_at', window),
  });
  return rows.filter(hasStarted);
}

/** One tally from every channel's own collection, added up. */
async function tallyCampaigns(pipeline: PipelineStage[]): Promise<Map<string, number>> {
  const rows = await Promise.all(allStores().map((store) => store.model.aggregate<Tally>(pipeline)));
  return sumBy(
    rows.flat(),
    (row) => row._id,
    (row) => row.count
  );
}

/** Every campaign there is, by where it stands now. */
export const countByState = () => tallyCampaigns([tallyOf('$status')]);

/** The people the audience check left out of the period's campaigns, by reason. */
export const loadLeftOut = (from: Date, to: Date) =>
  tallyCampaigns([
    { $match: { status: { $in: WENT_OUT }, started_at: inRange(from, to) } },
    { $unwind: '$check.skips' },
    { $group: { _id: '$check.skips.reason', count: { $sum: '$check.skips.count' } } },
  ]);

/** What people did with the period's messages, day by day. A mail server's opens and clicks are not counted. */
export const loadEngagement = (campaigns: readonly SentCampaign[], from: Date, to: Date) =>
  timeline({ campaign_id: { $in: campaigns.map((row) => row.campaign_id) }, at: inRange(from, to) }, 'day');
