import { firstFilled } from '../src/lib/text';

import type { SeoBlogPost, SeoFaq, SeoProduct } from './documents';

/**
 * schema.org JSON-LD for the pages a search engine can show as rich results:
 * a Product (price, stock, rating), a BreadcrumbList, and an FAQPage.
 */
export interface Crumb {
  name: string;
  url: string;
}

const SCHEMA = 'https://schema.org';

export function breadcrumbList(crumbs: Crumb[]) {
  return {
    '@context': SCHEMA,
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: crumb.url,
    })),
  };
}

export function productLd(product: SeoProduct, url: string, description: string) {
  const images = [...new Set([product.image_url, ...product.images].filter(Boolean))];
  const variant = product.variants.find((v) => v.id === product.default_variant_id) ?? product.variants[0];
  const ld: Record<string, unknown> = {
    '@context': SCHEMA,
    '@type': 'Product',
    name: product.title,
    image: images,
    description,
    sku: firstFilled(variant?.sku, product.slug),
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'INR',
      price: product.price.toFixed(2),
      availability: product.in_stock ? `${SCHEMA}/InStock` : `${SCHEMA}/OutOfStock`,
    },
  };
  if (product.brand_name) ld.brand = { '@type': 'Brand', name: product.brand_name };
  if (product.rating_count > 0) {
    ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: product.rating.toFixed(1), reviewCount: product.rating_count };
  }
  return ld;
}

/** A post on the store's blog, published by the store itself. */
export function blogPostLd(post: SeoBlogPost, url: string, description: string, publisher: string) {
  return {
    '@context': SCHEMA,
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    mainEntityOfPage: url,
    ...(post.image_url ? { image: [post.image_url] } : {}),
    datePublished: post.published_at,
    dateModified: post.updated_at,
    author: { '@type': 'Organization', name: publisher },
    publisher: { '@type': 'Organization', name: publisher },
  };
}

/** FAQPage rich result: each question with its accepted answer. */
export function faqPageLd(faqs: SeoFaq[]) {
  return {
    '@context': SCHEMA,
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}

/** A JSON-LD script tag, with `<` escaped so the data can never close the tag. */
export function jsonLdTag(data: unknown): string {
  const json = JSON.stringify(data).replaceAll('<', String.raw`\u003c`);
  return `<script type="application/ld+json">${json}</script>`;
}
