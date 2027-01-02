import { ECOMM_STORE_BUNDLE, flattenCatalogue } from '@duncit/i18n';

import { askApi } from './api';
import { siteUrl } from './config';
import { seoSettings } from './pages';

/**
 * /llms.txt: the store described for AI answer engines (llmstxt.org) — who it
 * is, what it sells and where each thing is, in plain links, so an assistant
 * can quote and send people to the right page without running the app.
 */
const COPY = flattenCatalogue(ECOMM_STORE_BUNDLE);

type Link = readonly [path: string, titleKey: string];

const SHOP_LINKS: readonly Link[] = [
  ['/shop', 'ecommStore.shelf.shopTitle'],
  ['/deals', 'ecommStore.deals.title'],
  ['/combos', 'ecommStore.combos.title'],
  ['/brands', 'ecommStore.menu.brands'],
  ['/breeds', 'ecommStore.breeds.title'],
  ['/pet-pods', 'ecommStore.pods.title'],
  ['/blog', 'ecommStore.blog.title'],
];

const HELP_LINKS: readonly Link[] = [
  ['/pages/shipping', 'ecommStore.pages.shipping'],
  ['/pages/returns', 'ecommStore.pages.returns'],
  ['/pages/terms', 'ecommStore.pages.terms'],
  ['/pages/about', 'ecommStore.pages.about'],
  ['/contact', 'ecommStore.contact.title'],
  ['/legal', 'ecommStore.legal.title'],
  ['/how-we-order-products', 'ecommStore.ranking.title'],
  ['/grievance', 'ecommStore.complaint.title'],
];

const AISLES_QUERY = /* GraphQL */ `
  query EcommLlmsAisles {
    storeNavigation {
      categories {
        name
        slug
      }
    }
  }
`;

interface Aisles {
  storeNavigation: { categories: { name: string; slug: string }[] };
}

/** Text that stays inside one line and cannot open or close a Markdown link. */
const inline = (text: string): string => text.replaceAll(/[[\]\r\n]+/g, ' ').trim();

const linkLine = (title: string, path: string): string => ['-', `[${inline(title)}](${siteUrl()}${path})`].join(' ');

const linkLines = (links: readonly Link[]): string[] => links.map(([path, key]) => linkLine(COPY[key] ?? path, path));

/** The file's text; only the name and summary while the store is closed, null when the API cannot say. */
export async function llmsTxt(): Promise<string | null> {
  const [settings, aisles] = await Promise.all([seoSettings(), askApi<Aisles>(AISLES_QUERY)]);
  if (!settings) return null;
  const about = inline(settings.seo_description || settings.tagline);
  const head = [`# ${inline(settings.store_name)}`, '', ...(about ? [`> ${about}`, ''] : [])];
  if (!settings.store_enabled) return head.join('\n');
  const categories = aisles?.storeNavigation.categories ?? [];
  const contact = [settings.support_email, settings.support_phone].filter(Boolean).map((way) => `- ${inline(way)}`);
  return [
    ...head,
    `## ${COPY['ecommStore.footer.shop']}`,
    ...linkLines(SHOP_LINKS),
    ...categories.map((category) => linkLine(category.name, `/c/${encodeURIComponent(category.slug)}`)),
    '',
    `## ${COPY['ecommStore.footer.help']}`,
    ...linkLines(HELP_LINKS),
    ...contact,
    '',
  ].join('\n');
}
