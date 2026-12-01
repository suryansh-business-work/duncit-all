import { GraphQLError } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { inSequence } from '@utils/in-sequence';
import { trimTrailingSlash } from '@utils/url';
import { SHORT_CODE_PATTERN } from '../../shortLink.codes';
import { ShortLinkModel, type ShortLinkSource } from '../../shortLink.model';
import { shortLinkService } from '../../shortLink.service';
import type { ScheduledPostInput } from '../../social/social.publish.service';
import { campaignSettings } from '../campaignSettings.service';
import { utmFor } from '../campaignUtm';
import type { SocialChannel } from '../campaign.types';
import { MarketingSocialCampaignModel, type SocialCampaignDoc } from './socialCampaign.model';
import { linksIn, swapLinks } from '../campaignText';

/**
 * A campaign's links, made its own. Every address in a post of it is swapped for
 * a short Duncit link before anything checks or approves the post, so what is
 * checked is what goes out, and whoever follows it is the campaign's to count.
 */

const SOURCE: Readonly<Record<SocialChannel, ShortLinkSource>> = {
  INSTAGRAM: 'INSTAGRAM',
  FACEBOOK: 'FACEBOOK',
  THREADS: 'THREADS',
  YOUTUBE: 'YOUTUBE',
  LINKEDIN: 'LINKEDIN',
  X: 'X_TWITTER',
};

const LABEL_MAX = 120;

const hostOf = (url: URL): string => url.host.replace(/^www\./, '');

/** The code of one of Duncit's short links; empty for any other address. */
function codeIn(address: string, websiteUrl: string): string {
  const url = new URL(address);
  const code = trimTrailingSlash(url.pathname).slice(1);
  return hostOf(url) === hostOf(new URL(websiteUrl)) && SHORT_CODE_PATTERN.test(code) ? code : '';
}

/** Where an address leads. A short link leads where it stands for, and may already be this campaign's. */
async function follow(doc: SocialCampaignDoc, address: string, websiteUrl: string): Promise<{ url: string; own: boolean }> {
  const code = codeIn(address, websiteUrl);
  const known = code ? await ShortLinkModel.findOne({ code }).select('campaign_id destination_url').lean() : null;
  return known ? { url: known.destination_url, own: known.campaign_id === doc.campaign_id } : { url: new URL(address).toString(), own: false };
}

interface Tracked {
  id: string;
  short_url: string;
}

async function make(doc: SocialCampaignDoc, url: string, userId: string): Promise<Tracked> {
  const input = { label: `Social campaign · ${doc.name}`.slice(0, LABEL_MAX), destination_url: url, source: SOURCE[doc.channel], medium: 'SOCIAL' as const };
  const made = await shortLinkService.create(input, userId).catch((error: unknown) => {
    if (!(error instanceof GraphQLError)) throw error;
    throw new GraphQLError(`${url} cannot be tracked. ${error.message}`, { extensions: { code: 'BAD_USER_INPUT', field: 'posts' } });
  });
  const { utm_enabled } = await campaignSettings();
  const utm_campaign = utm_enabled ? utmFor(doc.channel, doc.name, doc.campaign_id).campaign : null;
  // Not a campaign Short Links knows by itself, so its tag is set here, before the link has been seen anywhere.
  await ShortLinkModel.updateOne({ _id: made.id }, { $set: { campaign_id: doc.campaign_id, utm_campaign } });
  return { id: made.id, short_url: made.short_url };
}

/** The campaign's own link to a page: the one it has, or a new one. */
async function linkTo(doc: SocialCampaignDoc, url: string, websiteUrl: string, userId: string): Promise<Tracked> {
  const known = await ShortLinkModel.findOne({ campaign_id: doc.campaign_id, destination_url: url, is_active: true }).select('code').lean();
  if (known) return { id: String(known._id), short_url: `${trimTrailingSlash(websiteUrl)}/${known.code}` };
  return make(doc, url, userId);
}

/** Keep what a short link stands for with the campaign, once. */
async function remember(doc: SocialCampaignDoc, link: Tracked, url: string): Promise<void> {
  const label = url.replace(/^https?:\/\/(?:www\.)?/, '').slice(0, LABEL_MAX);
  await MarketingSocialCampaignModel.updateOne(
    { _id: doc._id, 'links.short_link_id': { $ne: link.id } },
    { $push: { links: { short_link_id: link.id, url, short_url: link.short_url, label } } }
  );
}

async function shortUrlOf(doc: SocialCampaignDoc, address: string, websiteUrl: string, userId: string): Promise<string> {
  const { url, own } = await follow(doc, address, websiteUrl);
  if (own) return address;
  const link = await linkTo(doc, url, websiteUrl, userId);
  await remember(doc, link, url);
  return link.short_url;
}

/** A campaign post with every link in it the campaign's own. A draft is left as it was typed: its links are made when it goes out. */
export async function trackedInput(input: ScheduledPostInput, campaignId: string, userId: string): Promise<ScheduledPostInput> {
  if (!campaignId || input.mode === 'DRAFT') return input;
  const doc = await MarketingSocialCampaignModel.findOne({ campaign_id: campaignId }).lean<SocialCampaignDoc>();
  if (!doc) return input;
  const captions = input.captions ?? [];
  const addresses = new Set([input.text, input.first_comment ?? '', ...captions.map((caption) => caption.text)].flatMap(linksIn));
  const { websiteUrl } = await getUrlConfigs();
  const own = new Map(await inSequence([...addresses], async (address): Promise<[string, string]> => [address, await shortUrlOf(doc, address, websiteUrl, userId)]));
  const swapped = (text: string): string => swapLinks(text, (address) => own.get(address) ?? address);
  return {
    ...input,
    text: swapped(input.text),
    first_comment: input.first_comment ? swapped(input.first_comment) : input.first_comment,
    captions: captions.length > 0 ? captions.map((caption) => ({ ...caption, text: swapped(caption.text) })) : input.captions,
  };
}
