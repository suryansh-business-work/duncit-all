import type { MetaAdEntry, MetaCampaignSnapshot } from './metaAds.types';

/**
 * A new read over the stored copy. Meta answers less about what has been
 * deleted or has aged out of its 37 months, and a read must not replace what
 * is known with nothing.
 */

/** Where an ad sent people is read off its creative, which a deleted ad no longer has. */
function keepingLinks(fresh: MetaAdEntry[], kept: MetaAdEntry[]): MetaAdEntry[] {
  const links = new Map(kept.map((ad) => [ad.ad_id, ad.link_urls]));
  return fresh.map((ad) => (ad.link_urls.length > 0 ? ad : { ...ad, link_urls: links.get(ad.ad_id) ?? [] }));
}

export function withHistory(fresh: MetaCampaignSnapshot, kept: MetaCampaignSnapshot | undefined): MetaCampaignSnapshot {
  if (!kept) return fresh;
  // Delivery it once reported and now does not is past what Meta keeps, not undone.
  const aged = fresh.impressions === 0 && kept.impressions > 0;
  const figures = aged
    ? {
        spend: kept.spend,
        impressions: kept.impressions,
        reach: kept.reach,
        clicks: kept.clicks,
        link_clicks: kept.link_clicks,
        results: kept.results,
        result_type: kept.result_type,
        cost_per_result: kept.cost_per_result,
        instagram_spend: kept.instagram_spend,
        facebook_spend: kept.facebook_spend,
        other_spend: kept.other_spend,
      }
    : {};
  // A deleted campaign is no longer listed: what it was set to is what was last read.
  const settings =
    fresh.status === 'DELETED'
      ? {
          daily_budget: kept.daily_budget,
          lifetime_budget: kept.lifetime_budget,
          budget_level: kept.budget_level,
          created_time: kept.created_time,
          start_time: kept.start_time,
          stop_time: kept.stop_time,
          targeted_places: kept.targeted_places,
        }
      : {};
  return { ...fresh, ...settings, ...figures, ads: aged ? kept.ads : keepingLinks(fresh.ads, kept.ads) };
}
