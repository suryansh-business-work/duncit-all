import { round2 } from '@utils/money';
import { WaCampaignModel } from '../../waCampaign.model';
import { campaignCost } from '../../waCampaign.cost';
import { attribute, type Attribution, type PlaceBook } from './acquisition.places';
import type { MetaAdCampaignDoc } from './metaAds.model';
import type { MetaAdEntry } from './metaAds.types';

/**
 * The two places acquisition money goes, as one kind of row: a Meta campaign
 * (split by the place each of its ads recruits for) and a WhatsApp campaign
 * sent through AiSensy.
 */

/** AiSensy bills in rupees, and the report is in rupees. */
export const REPORT_CURRENCY = 'INR';

export interface AcquisitionRow extends Omit<Attribution, 'searched'> {
  source: 'META' | 'WHATSAPP';
  id: string;
  name: string;
  currency: string;
  instagram_spend: number | null;
  other_meta_spend: number | null;
  whatsapp_spend: number | null;
  link_clicks: number;
  messages_delivered: number | null;
  /** True while AiSensy has not billed the campaign: the cost is then its rate times the messages sent. */
  cost_is_estimate: boolean;
  targeted_places: string[];
}

const spendWhere = (ad: MetaAdEntry, wanted: (platform: string) => boolean): number =>
  ad.platforms.reduce((total, p) => (wanted(p.platform) ? total + p.spend : total), 0);

const unique = <T>(values: T[]): T[] => [...new Set(values)];

/** A Meta row's money is always a number: it is what its ads are added up into. */
type MetaRow = AcquisitionRow & { instagram_spend: number; other_meta_spend: number };

/** One campaign's ads that are about the topic, merged by the place and whether they recruit for a group. */
export function metaRows(book: PlaceBook, campaign: MetaAdCampaignDoc, topic: string): AcquisitionRow[] {
  const rows = new Map<string, MetaRow>();
  for (const ad of campaign.ads) {
    const { searched, ...found } = attribute(book, ad.link_urls, [campaign.name, ad.adset_name, ad.name]);
    if (!searched.includes(topic)) continue;
    const key = `${found.location}|${found.group_acquisition}`;
    const row = rows.get(key) ?? {
      ...found,
      source: 'META' as const,
      id: campaign.campaign_id,
      name: campaign.name,
      currency: campaign.currency,
      instagram_spend: 0,
      other_meta_spend: 0,
      whatsapp_spend: null,
      link_clicks: 0,
      messages_delivered: null,
      cost_is_estimate: false,
      targeted_places: campaign.targeted_places,
    };
    row.instagram_spend = round2(row.instagram_spend + spendWhere(ad, (p) => p === 'instagram'));
    row.other_meta_spend = round2(row.other_meta_spend + spendWhere(ad, (p) => p !== 'instagram'));
    row.link_clicks += ad.platforms.reduce((total, p) => total + p.link_clicks, 0);
    row.evidence = unique([...row.evidence, ...found.evidence]);
    row.tracking_links = unique([...row.tracking_links, ...found.tracking_links]);
    rows.set(key, row);
  }
  return [...rows.values()];
}

/** Every WhatsApp campaign that sent at least one message. */
export const sentWhatsappCampaigns = () =>
  WaCampaignModel.find({ sent_count: { $gt: 0 } })
    .select('campaign_id name wa_campaign_name template_name template_params buttons tracked_links msg_rate billed_cost sent_count delivered_count')
    .lean();

export type SentWhatsappCampaign = Awaited<ReturnType<typeof sentWhatsappCampaigns>>[number];

export const whatsappUrls = (campaign: SentWhatsappCampaign): string[] =>
  [
    ...(campaign.template_params ?? []),
    ...(campaign.buttons ?? []).flatMap((button) => [button.url, button.value]),
    ...(campaign.tracked_links ?? []).map((link) => link.url),
    // A campaign is read without the model's defaults, so an old one may hold a button with no address.
  ].filter((value) => typeof value === 'string' && value.startsWith('http'));

export function whatsappRows(book: PlaceBook, campaign: SentWhatsappCampaign, topic: string): AcquisitionRow[] {
  const names = [campaign.name, campaign.wa_campaign_name, campaign.template_name].filter((name) => typeof name === 'string');
  const { searched, ...found } = attribute(book, whatsappUrls(campaign), names);
  if (!searched.includes(topic)) return [];
  return [
    {
      ...found,
      source: 'WHATSAPP',
      id: campaign.campaign_id,
      name: campaign.name,
      currency: REPORT_CURRENCY,
      instagram_spend: null,
      other_meta_spend: null,
      whatsapp_spend: round2(campaignCost(campaign)),
      link_clicks: (campaign.tracked_links ?? []).reduce((total, link) => total + link.click_count, 0),
      messages_delivered: campaign.delivered_count,
      cost_is_estimate: campaign.billed_cost === null || campaign.billed_cost === undefined,
      targeted_places: [],
    },
  ];
}
