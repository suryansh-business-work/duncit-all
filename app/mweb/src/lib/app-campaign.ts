import { gql } from '@apollo/client';
import { logs } from '@duncit/logs';
import { apolloClient } from '../apollo';

/**
 * Telling an app campaign — a notification, a popup or a status sent from the
 * Campaigns console — what the signed-in member did with it. What belongs to no
 * campaign is reported to nobody, so everything made the old way stays as it was.
 */

export const RECORD_APP_CAMPAIGN_EVENT = gql`
  mutation RecordAppCampaignEvent($input: AppCampaignEventInput!) {
    recordAppCampaignEvent(input: $input)
  }
`;

/** On an address somebody reached through a campaign's push: the campaign. The service worker puts it there. */
export const CAMPAIGN_PARAM = 'dcn';

/** Where the service worker keeps the campaigns whose link left the app: there is no address to put it on. */
export const CLICKS_CACHE = 'duncit-campaign-clicks';

export interface AppCampaignEvent {
  channel: 'NOTIFICATION' | 'POPUP' | 'STATUS';
  campaignId?: string | null;
  kind: 'VIEWED' | 'CLICKED' | 'DISMISSED';
  /** The link that was followed. */
  url?: string | null;
}

/** Report one thing a member did: true once the campaign has been told. It never rejects, so nothing has to wait for it. */
export async function reportAppCampaign({ channel, campaignId, kind, url }: AppCampaignEvent): Promise<boolean> {
  if (!campaignId) return false;
  try {
    await apolloClient.mutate<{ recordAppCampaignEvent: boolean }>({
      mutation: RECORD_APP_CAMPAIGN_EVENT,
      variables: { input: { channel, campaign_id: campaignId, kind, url: url ?? null } },
    });
    return true;
  } catch (error) {
    logs.mWeb.warn('app-campaign', 'report', { error, campaign_id: campaignId, kind });
    return false;
  }
}

/** Report the pushes whose link left the app. One that could not be told is kept for next time; like a report, it never rejects. */
export async function reportKeptClicks(): Promise<void> {
  if (!('caches' in globalThis)) return;
  try {
    const cache = await globalThis.caches.open(CLICKS_CACHE);
    const tell = async (kept: Request) => {
      const campaignId = new URL(kept.url).searchParams.get(CAMPAIGN_PARAM);
      if (await reportAppCampaign({ channel: 'NOTIFICATION', campaignId, kind: 'CLICKED' })) await cache.delete(kept);
    };
    await Promise.all((await cache.keys()).map((kept) => tell(kept)));
  } catch (error) {
    logs.mWeb.warn('app-campaign', 'keptClicks', { error });
  }
}
