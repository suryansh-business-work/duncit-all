import { PUBLIC_URL_PATTERN } from '@duncit/forms';

/** What the server holds each value of an app campaign to (campaigns/campaign.limits.ts). */
export const APP_LIMITS = {
  titleMin: 3,
  titleMax: 120,
  bodyMin: 5,
  bodyMax: 1_000,
  urlMax: 600,
  ctaLabelMax: 60,
  ctaUrlMax: 500,
  captionMax: 300,
} as const;

/** Where a tap may go: an app path, or a web address. */
export const isAppLink = (link: string): boolean => link.startsWith('/') || PUBLIC_URL_PATTERN.test(link);

/** The same of a status, which opens its address inside the apps: that has to be https, and neither may hold a space. */
export function isStatusLink(link: string): boolean {
  const address = link.startsWith('/') ? `https://app${link}` : link;
  return address.startsWith('https://') && PUBLIC_URL_PATTERN.test(address);
}

/** A picture or a video that was uploaded: the apps read it from where it is kept. */
export const isUploaded = (url: string): boolean => PUBLIC_URL_PATTERN.test(url);
