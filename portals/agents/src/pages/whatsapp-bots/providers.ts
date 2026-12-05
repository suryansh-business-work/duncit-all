import type { WhatsappBotProvider } from '@duncit/gql-types';

/** The two WhatsApp providers' URL slugs: `/whatsapp/aisensy` and `/whatsapp/openwa`. */
const PROVIDER_BY_SLUG: Readonly<Record<string, WhatsappBotProvider>> = { aisensy: 'AISENSY', openwa: 'OPENWA' };

/** The provider a URL slug names; anything else is null, and the page goes home. */
export function providerOfSlug(slug: string | undefined): WhatsappBotProvider | null {
  return (slug && Object.hasOwn(PROVIDER_BY_SLUG, slug) && PROVIDER_BY_SLUG[slug]) || null;
}

/** A provider's section: its bots list, numbers, sessions and logs. */
export const sectionPathOf = (provider: WhatsappBotProvider): string => `/whatsapp/${provider.toLowerCase()}`;
