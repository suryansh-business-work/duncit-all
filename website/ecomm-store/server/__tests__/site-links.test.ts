import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setProductDomains } from '@duncit/utils';

import { robotsTxt, sitemapXml } from '../crawl';
import {
  SEO_BLOG_POST,
  SEO_BRANDS,
  SEO_CATEGORY,
  SEO_COMBO,
  SEO_PAGE,
  SEO_PRODUCT,
  SEO_SETTINGS,
  SEO_SITEMAP,
  type SeoBlogPost,
  type SeoBrand,
  type SeoPage,
  type SeoProduct,
  type SeoSettings,
  type SeoShelf,
} from '../documents';
import { headFor } from '../pages';

const answers = new Map<string, unknown>();

vi.mock('../api', () => ({ askApi: async (query: string) => answers.get(query) ?? null }));

const SITE = 'https://pets.example.com';

const settings: SeoSettings = {
  store_name: 'Duncit Pet Store',
  tagline: 'Everything for your pets',
  seo_title: '',
  seo_description: 'Food and toys',
  og_image_url: '',
  store_enabled: true,
  favicon_url: '',
  logo_url: '',
  support_email: '',
  support_phone: '',
  social_links: [],
  active_occasion: null,
};

const product: SeoProduct = {
  title: 'Kibble',
  slug: 'kibble',
  seo_title: '',
  seo_description: '',
  short_description: 'Dry food',
  description: 'Dry food for dogs',
  image_url: '',
  images: [],
  price: 499,
  in_stock: true,
  rating: 0,
  rating_count: 0,
  brand_name: '',
  default_variant_id: null,
  variants: [],
  breadcrumbs: [{ name: 'Dog food', slug: 'dog-food' }],
  faqs: [],
};

const shelf: SeoShelf = { name: 'Puppy food', slug: 'puppy-food', description: 'For puppies', image_url: '', parent: { name: 'Dog food', slug: 'dog-food' } };
const brand: SeoBrand = { id: 'b1', name: 'Acme', slug: 'acme', logo_url: '', tagline: 'Good food' };
const page: SeoPage = { title: 'Gift guide', slug: 'gifts', seo_title: '', seo_description: '', updated_at: '2026-12-01' };

beforeEach(() => {
  setProductDomains({ ecomm_url: SITE });
  answers.set(SEO_SETTINGS, { storeSettings: settings });
});

afterEach(() => {
  setProductDomains(null);
  answers.clear();
});

describe('canonical links follow the Tech-portal ecomm_url', () => {
  it('the home page and its organisation JSON-LD', async () => {
    const head = await headFor('/');
    expect(head?.meta.url).toBe(`${SITE}/`);
    expect(JSON.stringify(head?.structured)).toContain(`"url":"${SITE}/"`);
  });

  it('a fixed page', async () => {
    expect((await headFor('/deals'))?.meta.url).toBe(`${SITE}/deals`);
  });

  it('a product and its breadcrumbs', async () => {
    answers.set(SEO_PRODUCT, { storeProduct: product });
    const head = await headFor('/p/kibble');
    expect(head?.meta.url).toBe(`${SITE}/p/kibble`);
    const ld = JSON.stringify(head?.structured);
    expect(ld).toContain(`"item":"${SITE}/c/dog-food"`);
    expect(ld).toContain(`"item":"${SITE}/"`);
  });

  it('a category under its parent', async () => {
    answers.set(SEO_CATEGORY, { storeCategory: shelf });
    const head = await headFor('/c/puppy-food');
    expect(head?.meta.url).toBe(`${SITE}/c/puppy-food`);
    const ld = JSON.stringify(head?.structured);
    expect(ld).toContain(`"item":"${SITE}/c/dog-food"`);
    expect(ld).toContain(`"item":"${SITE}/"`);
  });

  it('a brand', async () => {
    answers.set(SEO_BRANDS, { storeBrands: [brand] });
    const head = await headFor('/brand/acme');
    expect(head?.meta.url).toBe(`${SITE}/brand/acme`);
    const ld = JSON.stringify(head?.structured);
    expect(ld).toContain(`"item":"${SITE}/brands"`);
    expect(ld).toContain(`"item":"${SITE}/"`);
  });

  it('an authored page', async () => {
    answers.set(SEO_PAGE, { storePage: page });
    expect((await headFor('/pages/gifts'))?.meta.url).toBe(`${SITE}/pages/gifts`);
  });

  it('robots.txt and the sitemap', async () => {
    answers.set(SEO_SITEMAP, { storeSitemap: [{ kind: 'PRODUCT', slug: 'kibble', updated_at: null }] });
    expect(robotsTxt()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    const xml = await sitemapXml();
    expect(xml).toContain(`<loc>${SITE}/shop</loc>`);
    expect(xml).toContain(`<loc>${SITE}/p/kibble</loc>`);
  });

  it('a switched-off store hides the shop from search but not its legal and complaint pages', async () => {
    answers.set(SEO_SETTINGS, { storeSettings: { ...settings, store_enabled: false } });
    expect((await headFor('/shop'))?.meta).toMatchObject({ noindex: true });
    const legal = await headFor('/legal');
    expect(legal?.meta.noindex ?? false).toBe(false);
    expect(legal?.meta.title).toContain('Legal');
  });

  it('a later answer from the Tech portal lands on the next request', async () => {
    expect(robotsTxt()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    setProductDomains({ ecomm_url: 'https://store.example.com' });
    expect(robotsTxt()).toContain('Sitemap: https://store.example.com/sitemap.xml');
    expect((await headFor('/deals'))?.meta.url).toBe('https://store.example.com/deals');
  });
});

describe('a blog post', () => {
  const post: SeoBlogPost = {
    title: 'Collar or harness',
    slug: 'collar-or-harness',
    excerpt: 'Which one for walks.',
    image_url: 'https://img.duncit.com/walk.webp',
    published_at: '2026-12-20T10:00:00.000Z',
    updated_at: '2026-12-21T10:00:00.000Z',
    seo_title: '',
    seo_description: '',
  };

  it('describes itself to a search engine and a shared link', async () => {
    answers.set(SEO_SETTINGS, { storeSettings: settings });
    answers.set(SEO_BLOG_POST, { storeBlogPost: post });
    const head = await headFor('/blog/collar-or-harness');
    expect(head?.meta).toMatchObject({ title: 'Collar or harness', description: 'Which one for walks.', url: `${SITE}/blog/collar-or-harness`, imageUrl: post.image_url, largeImage: true });
    expect(head?.structured[0]).toMatchObject({ '@type': 'BlogPosting', headline: 'Collar or harness', image: [post.image_url], datePublished: post.published_at, publisher: { name: 'Duncit Pet Store' } });
    expect(head?.structured[1]).toMatchObject({ '@type': 'BreadcrumbList', itemListElement: [{ name: 'Duncit Pet Store' }, { item: `${SITE}/blog` }, { name: 'Collar or harness' }] });
  });

  it('claims no picture when it has none, and is a 404 once it is gone', async () => {
    answers.set(SEO_SETTINGS, { storeSettings: settings });
    answers.set(SEO_BLOG_POST, { storeBlogPost: { ...post, image_url: '' } });
    const head = await headFor('/blog/collar-or-harness');
    expect(head?.meta).toMatchObject({ imageUrl: null, largeImage: false });
    expect(head?.structured[0]).not.toHaveProperty('image');
    answers.set(SEO_BLOG_POST, { storeBlogPost: null });
    expect((await headFor('/blog/collar-or-harness'))?.notFound).toBe(true);
    expect((await headFor('/blog'))?.meta.title).toBe('Pet care blog');
  });

  it('is in the sitemap', async () => {
    answers.set(SEO_SETTINGS, { storeSettings: settings });
    answers.set(SEO_SITEMAP, { storeSitemap: [{ kind: 'BLOG', slug: 'collar-or-harness', updated_at: post.updated_at }] });
    const xml = await sitemapXml();
    expect(xml).toContain(`<loc>${SITE}/blog/collar-or-harness</loc>`);
    expect(xml).toContain(`<loc>${SITE}/blog</loc>`);
  });
});

describe('a combo', () => {
  const combo = { name: 'Puppy starter', description: 'First food and a bowl.', image_url: '', items: [{ image_url: 'https://img.duncit.com/food.webp' }] };

  it('has a head of its own, a place in the sitemap, and a 404 once it has ended', async () => {
    answers.set(SEO_COMBO, { storeCombo: combo });
    const head = await headFor('/combos/puppy-starter');
    expect(head?.meta).toMatchObject({ title: 'Puppy starter', description: 'First food and a bowl.', url: `${SITE}/combos/puppy-starter`, imageUrl: 'https://img.duncit.com/food.webp' });
    expect(head?.structured[0]).toMatchObject({ '@type': 'BreadcrumbList', itemListElement: [{ name: 'Duncit Pet Store' }, { name: 'Better together', item: `${SITE}/combos` }, { name: 'Puppy starter' }] });
    answers.set(SEO_COMBO, { storeCombo: { ...combo, description: '', items: [] } });
    expect((await headFor('/combos/puppy-starter'))?.meta).toMatchObject({ description: 'Food and toys', imageUrl: null });
    answers.set(SEO_COMBO, { storeCombo: null });
    expect((await headFor('/combos/puppy-starter'))?.notFound).toBe(true);
    answers.set(SEO_SITEMAP, { storeSitemap: [{ kind: 'COMBO', slug: 'puppy-starter', updated_at: null }] });
    expect(await sitemapXml()).toContain(`<loc>${SITE}/combos/puppy-starter</loc>`);
  });
});
