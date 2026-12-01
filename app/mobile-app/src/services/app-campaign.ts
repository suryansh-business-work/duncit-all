import { logs } from '@duncit/logs';

import type { AppCampaignChannel, AppCampaignEventKind } from '@/generated/graphql/graphql';
import { RecordAppCampaignEventDocument } from '@/graphql/app-campaign';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * Telling an app campaign — a notification, a popup or a status sent from the
 * Campaigns console — what the signed-in member did with it. What belongs to no
 * campaign is reported to nobody, so everything made the old way stays as it was.
 * The native twin of mWeb's `lib/app-campaign.ts` (rule 27).
 */
export interface AppCampaignEvent {
  channel: AppCampaignChannel;
  campaignId?: string | null;
  kind: AppCampaignEventKind;
  /** The link that was followed. */
  url?: string | null;
}

/** Report one thing a member did: true once the campaign has been told. It never
 * rejects, so nothing has to wait for it. */
export async function reportAppCampaign({
  channel,
  campaignId,
  kind,
  url,
}: AppCampaignEvent): Promise<boolean> {
  if (!campaignId) return false;
  try {
    const input = { channel, campaign_id: campaignId, kind, url: url ?? null };
    await graphqlRequest(RecordAppCampaignEventDocument, { input }, { auth: true });
    return true;
  } catch (error) {
    logs.mobileApp.warn('app-campaign', 'report', { error, campaign_id: campaignId, kind });
    return false;
  }
}
