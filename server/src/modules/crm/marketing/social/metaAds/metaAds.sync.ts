import { mongo } from 'mongoose';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { configuredAdAccounts, type AdsConfig } from '../boost/boost.config';
import { fetchAccount } from './metaAds.fetch';
import { withHistory } from './metaAds.history';
import { MetaAdCampaignModel, MetaAdSyncModel, type MetaAdCampaignDoc } from './metaAds.model';
import type { MetaCampaignSnapshot } from './metaAds.types';

/**
 * Copying each ad account's history from Meta. A read that fails part way saves
 * nothing and leaves the last copy, with the reason it is no newer.
 */

const COMPONENT = 'meta-ads-sync';
/** A read older than this was cut off (a restart), so another may start. */
const STALE_MS = 15 * 60 * 1000;
const TICK_MS = 6 * 60 * 60 * 1000;
const FIRST_DELAY_MS = 3 * 60 * 1000;

/** True when this call now holds the account's read; false while another does. */
async function claim(ad_account_id: string, now: Date): Promise<boolean> {
  try {
    await MetaAdSyncModel.updateOne(
      { ad_account_id, $or: [{ running: false }, { started_at: { $lt: new Date(now.getTime() - STALE_MS) } }] },
      { $set: { running: true, started_at: now } },
      { upsert: true }
    );
    return true;
  } catch (error) {
    // The row exists and is held, so the upsert collided with it.
    if (error instanceof mongo.MongoServerError && error.code === 11000) return false;
    throw error;
  }
}

/** Writes a read of the account over the copy already held. */
async function save(ad_account_id: string, currency: string, campaigns: MetaCampaignSnapshot[], now: Date): Promise<void> {
  if (campaigns.length === 0) return;
  const stored = await MetaAdCampaignModel.find({ ad_account_id }).lean<MetaAdCampaignDoc[]>();
  const kept = new Map(stored.map((campaign) => [campaign.campaign_id, campaign]));
  await MetaAdCampaignModel.bulkWrite(
    campaigns.map((campaign) => ({
      updateOne: {
        filter: { ad_account_id, campaign_id: campaign.campaign_id },
        update: { $set: { ...withHistory(campaign, kept.get(campaign.campaign_id)), ad_account_id, currency, synced_at: now } },
        upsert: true,
      },
    }))
  );
}

async function syncAccount(config: AdsConfig, now: Date): Promise<void> {
  const ad_account_id = config.adAccountId;
  if (!(await claim(ad_account_id, now))) return;
  try {
    const { name, currency, campaigns } = await fetchAccount(config);
    await save(ad_account_id, currency, campaigns, now);
    await MetaAdSyncModel.updateOne(
      { ad_account_id },
      { $set: { running: false, name, currency, last_synced_at: now, campaigns: campaigns.length, error: '' } }
    );
    logs.server.info(COMPONENT, 'sync', { ad_account_id, campaigns: campaigns.length });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await MetaAdSyncModel.updateOne({ ad_account_id }, { $set: { running: false, error: reason } });
    logs.server.warn(COMPONENT, 'sync', { ad_account_id, msg: reason });
  }
}

/** Every configured ad account, one after another. */
export async function syncMetaAds(now = new Date()): Promise<void> {
  await inSequence(await configuredAdAccounts(), (config) => syncAccount(config, now));
}

export const startMetaAdsScheduler = (): (() => void) =>
  startClusterJob({
    component: COMPONENT,
    operation: 'sync',
    firstDelayMs: FIRST_DELAY_MS,
    intervalMs: TICK_MS,
    run: () => syncMetaAds(),
  });
