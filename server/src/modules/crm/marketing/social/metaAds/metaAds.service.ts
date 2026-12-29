import type { HydratedDocument } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { adsAppSettings, configuredAdAccounts } from '../boost/boost.config';
import { MetaAdCampaignModel, MetaAdSyncModel, type MetaAdCampaignDoc } from './metaAds.model';

/** What the stored copy of Meta's history says: how the reading stands, and campaign by campaign. */

const CAMPAIGN_TABLE: TableEntityConfig = {
  searchFields: ['name'],
  sortFields: { created_time: 'created_time', spend: 'spend', instagram_spend: 'instagram_spend', name: 'name' },
  filterFields: {
    name: { type: 'string' },
    status: { type: 'enum' },
    objective: { type: 'enum' },
    ad_account_id: { type: 'enum' },
    created_time: { type: 'date' },
    spend: { type: 'number' },
  },
  defaultSort: { created_time: -1 },
};

const iso = (at: Date | null | undefined): string | null => (at ? new Date(at).toISOString() : null);

const campaignView = (doc: MetaAdCampaignDoc) => ({
  ...doc,
  id: String(doc._id),
  created_time: iso(doc.created_time),
  start_time: iso(doc.start_time),
  stop_time: iso(doc.stop_time),
  synced_at: iso(doc.synced_at),
});

export async function metaAdsStatus() {
  const [saved, syncs, apps] = await Promise.all([configuredAdAccounts(), MetaAdSyncModel.find().lean(), adsAppSettings()]);
  const ids = [...new Set([...saved.map((config) => config.adAccountId), ...syncs.map((sync) => sync.ad_account_id)])];
  return {
    configured: saved.length > 0,
    accounts: ids.map((ad_account_id) => {
      const sync = syncs.find((row) => row.ad_account_id === ad_account_id);
      return {
        ad_account_id,
        name: sync?.name ?? '',
        currency: sync?.currency ?? '',
        configured: saved.some((config) => config.adAccountId === ad_account_id),
        syncing: sync?.running ?? false,
        last_synced_at: iso(sync?.last_synced_at),
        campaigns: sync?.campaigns ?? 0,
        error: sync?.error ?? '',
      };
    }),
    apps,
  };
}

export async function metaAdCampaignsTable(input: TableQueryInput | null | undefined) {
  const { docs, total, page, page_size } = await runTableQuery<HydratedDocument<MetaAdCampaignDoc>>(
    MetaAdCampaignModel,
    {},
    input,
    CAMPAIGN_TABLE,
    { projection: { ads: 0 } }
  );
  // The table reads hydrated documents: spreading one would copy Mongoose's internals, not its fields.
  return { rows: docs.map((doc) => campaignView(doc.toObject<MetaAdCampaignDoc>())), total, page, page_size };
}
