import { makeWebsiteBannerSchema, websiteBannerDefaults, websiteBannerMessages, type Translate, type WebsiteBannerValues } from '@duncit/forms/schemas';
import type { WebsiteBannerInput } from '@duncit/gql-types';
import type { BannerKind, BannerRow } from '../queries';

export type { WebsiteBannerValues as BannerValues };

/** The shared banner rules (@duncit/forms/schemas), worded in the console's language. */
export const bannerSchema = (t: Translate) => makeWebsiteBannerSchema(websiteBannerMessages(t));

/**
 * A banner's form opens with what it has, or a new one switched off. Field by
 * field, so nothing the server answered with (its id, tracking id, counts or
 * Apollo's __typename) is ever sent back.
 */
export const toBannerValues = (kind: BannerKind, row: BannerRow | null): WebsiteBannerValues => {
  if (!row) return websiteBannerDefaults(kind);
  return {
    kind: row.kind,
    name: row.name,
    sites: [...row.sites],
    priority: row.priority,
    enabled: row.enabled,
    dismissible: row.dismissible,
    theme: row.theme,
    link_url: row.link_url,
    link_label: row.link_label,
    text: row.text,
    icon: row.icon,
    terms_url: row.terms_url,
    terms_label: row.terms_label,
    animation: row.animation,
    marquee_speed: row.marquee_speed,
    marquee_direction: row.marquee_direction,
    pages: [...row.pages],
    position: row.position,
    style: row.style,
    heading: row.heading,
    body: row.body,
    image_desktop: row.image_desktop,
    image_mobile: row.image_mobile,
    image_alt: row.image_alt,
  };
};

/** Every field is sent: the server saves the whole banner. */
export const toBannerInput = (values: WebsiteBannerValues): WebsiteBannerInput => ({ ...values });
