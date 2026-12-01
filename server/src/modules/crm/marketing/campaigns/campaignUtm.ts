import { getUrlConfigs } from '@config/url-configs';
import type { CampaignChannel } from './campaign.types';

/** The tags a campaign puts on links to Duncit pages. Stored with it when it launches. */
export interface CampaignUtm {
  source: string;
  medium: string;
  campaign: string;
}

const SOURCE: Readonly<Record<CampaignChannel, string>> = {
  EMAIL: 'email',
  WHATSAPP: 'whatsapp',
  NOTIFICATION: 'push',
  POPUP: 'app_popup',
  STATUS: 'app_status',
  INSTAGRAM: 'instagram',
  FACEBOOK: 'facebook',
  THREADS: 'threads',
  YOUTUBE: 'youtube',
  LINKEDIN: 'linkedin',
  X: 'x',
};

/** A name as a tag: lower case, words joined with a hyphen, and the campaign's own id so two of one name differ. */
export function campaignSlug(name: string, campaignId: string): string {
  const words = name.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return [...words.slice(0, 8), campaignId.replaceAll('-', '').slice(0, 6)].join('-').slice(0, 80);
}

export const utmFor = (channel: CampaignChannel, name: string, campaignId: string): CampaignUtm => ({
  source: SOURCE[channel],
  medium: 'campaign',
  campaign: campaignSlug(name, campaignId),
});

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** The last two labels: duncit.com, for every Duncit address there is. */
const rootOf = (host: string): string => host.split('.').slice(-2).join('.');

/** Whether an address is one of Duncit's own. */
export async function isDuncitUrl(url: string): Promise<boolean> {
  const host = hostOf(url);
  if (!host) return false;
  const { websiteUrl, mwebUrl, partnersUrl, adsUrl, serverUrl } = await getUrlConfigs();
  const own = [websiteUrl, mwebUrl, partnersUrl, adsUrl, serverUrl].map(hostOf).filter(Boolean);
  return own.some((known) => host === known || (known.includes('.') && host.endsWith(`.${rootOf(known)}`)) || host === rootOf(known));
}

/** A link with the campaign's tags. Ones it already carries are kept, and a page that is not Duncit's is left alone. */
export async function tagLink(url: string, utm: CampaignUtm | null | undefined): Promise<string> {
  if (!utm?.campaign || !(await isDuncitUrl(url))) return url;
  const tagged = new URL(url);
  const tags = { utm_source: utm.source, utm_medium: utm.medium, utm_campaign: utm.campaign };
  for (const [key, value] of Object.entries(tags)) if (!tagged.searchParams.has(key)) tagged.searchParams.set(key, value);
  return tagged.toString();
}
