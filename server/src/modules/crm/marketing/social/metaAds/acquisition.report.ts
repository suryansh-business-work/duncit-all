import { z } from 'zod';
import { round2 } from '@utils/money';
import { validate } from '@utils/validate';
import { attribute, groupLinks, normalised, placeBook } from './acquisition.places';
import { REPORT_CURRENCY, metaRows, sentWhatsappCampaigns, whatsappRows, whatsappUrls, type AcquisitionRow } from './acquisition.sources';
import { MetaAdCampaignModel, MetaAdSyncModel, type MetaAdCampaignDoc } from './metaAds.model';

/**
 * What recruiting for WhatsApp groups cost, place by place: Meta's actual spend
 * and AiSensy's charges for the campaigns about one topic. Budgets are not in
 * it, clicks are not joins, and a figure that has not been read is null, never
 * zero.
 */

const topicSchema = z.string().trim().min(2, 'keyword: at least two letters').max(60);

/** Rounding between Meta's campaign total and the sum of its ads. */
const TOLERANCE = 1;

interface Figures {
  instagram_spend: number | null;
  other_meta_spend: number | null;
  whatsapp_spend: number;
  total_spend: number | null;
  meta_link_clicks: number;
  whatsapp_link_clicks: number;
  whatsapp_messages_delivered: number;
  meta_campaigns: number;
  whatsapp_campaigns: number;
}

const sum = (rows: AcquisitionRow[], pick: (row: AcquisitionRow) => number | null): number =>
  round2(rows.reduce((total, row) => total + (pick(row) ?? 0), 0));

/** The rows' money in rupees. Without a read of Meta, what it cost is unknown, and so is the total. */
function figuresOf(rows: AcquisitionRow[], metaRead: boolean): Figures {
  const meta = rows.filter((row) => row.source === 'META');
  const whatsapp = rows.filter((row) => row.source === 'WHATSAPP');
  const rupees = meta.filter((row) => row.currency === REPORT_CURRENCY);
  const instagram = sum(rupees, (row) => row.instagram_spend);
  const other = sum(rupees, (row) => row.other_meta_spend);
  const wa = sum(whatsapp, (row) => row.whatsapp_spend);
  return {
    instagram_spend: metaRead ? instagram : null,
    other_meta_spend: metaRead ? other : null,
    whatsapp_spend: wa,
    total_spend: metaRead ? round2(instagram + other + wa) : null,
    meta_link_clicks: sum(meta, (row) => row.link_clicks),
    whatsapp_link_clicks: sum(whatsapp, (row) => row.link_clicks),
    whatsapp_messages_delivered: sum(whatsapp, (row) => row.messages_delivered),
    meta_campaigns: new Set(meta.map((row) => row.id)).size,
    whatsapp_campaigns: new Set(whatsapp.map((row) => row.id)).size,
  };
}

const unreconciled = (campaign: MetaAdCampaignDoc): boolean =>
  Math.abs(campaign.spend - (campaign.instagram_spend + campaign.facebook_spend + campaign.other_spend)) > TOLERANCE;

export async function adAcquisitionReport(keyword: string) {
  const topic = normalised(await validate(topicSchema, keyword)).trim();
  const [campaigns, sent, links, syncs] = await Promise.all([
    MetaAdCampaignModel.find().sort({ created_time: -1 }).lean<MetaAdCampaignDoc[]>(),
    sentWhatsappCampaigns(),
    groupLinks(),
    MetaAdSyncModel.find().lean(),
  ]);
  const urls = [...campaigns.flatMap((c) => c.ads.flatMap((ad) => ad.link_urls)), ...sent.flatMap(whatsappUrls)];
  const book = await placeBook(urls, links);

  const rows = [...campaigns.flatMap((c) => metaRows(book, c, topic)), ...sent.flatMap((c) => whatsappRows(book, c, topic))];
  const acquisition = rows.filter((row) => row.group_acquisition);
  const read = syncs.map((sync) => sync.last_synced_at).filter((at): at is Date => Boolean(at));
  const metaRead = read.length > 0;
  const about = new Set(rows.map((row) => row.id));

  return {
    keyword: topic,
    currency: REPORT_CURRENCY,
    meta_available: metaRead,
    meta_synced_at: metaRead ? new Date(Math.max(...read.map((at) => at.getTime()))).toISOString() : null,
    meta_error: syncs.map((sync) => sync.error).filter(Boolean).join(' · '),
    totals: { location: '', ...figuresOf(acquisition, metaRead) },
    locations: [...new Set(acquisition.map((row) => row.location))]
      .sort((a, b) => a.localeCompare(b))
      .map((location) => ({ location, ...figuresOf(acquisition.filter((row) => row.location === location), metaRead) })),
    campaigns: acquisition,
    other_campaigns: rows.filter((row) => !row.group_acquisition),
    tracking_links: links
      .map((link) => ({ link, found: attribute(book, [link.destination_url], [link.label]) }))
      .filter(({ found }) => found.searched.includes(topic))
      .map(({ link, found }) => ({
        code: link.code,
        label: link.label,
        source: link.source,
        medium: link.medium,
        link_clicks: link.click_count,
        destination_url: link.destination_url,
        location: found.location,
      })),
    other_currency_campaigns: acquisition.filter((row) => row.currency !== REPORT_CURRENCY).map((row) => row.name),
    unreconciled_campaigns: campaigns.filter((c) => about.has(c.campaign_id) && unreconciled(c)).map((c) => c.name),
    group_joins: null,
  };
}
