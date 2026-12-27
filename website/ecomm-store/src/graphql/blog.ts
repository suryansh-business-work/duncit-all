import { gql, type TypedDocumentNode } from '@apollo/client';

import type { NoVars } from './types';

/** A post of the store's own blog, as a card. */
export interface StoreBlogCard {
  id: string;
  title: string;
  slug: string;
  topic: string;
  excerpt: string;
  image_url: string;
  dark_image_url: string;
  image_alt: string;
  minutes: number;
  published_at: string;
}

export interface StoreBlogPost extends StoreBlogCard {
  content_html: string;
  seo_title: string;
  seo_description: string;
}

export const BLOG_CARD_FIELDS = `id title slug topic excerpt image_url dark_image_url image_alt minutes published_at`;

export const STORE_BLOG_POSTS: TypedDocumentNode<{ storeBlogPosts: StoreBlogCard[] }, NoVars> = gql`
  query EcommStoreBlogPosts {
    storeBlogPosts { ${BLOG_CARD_FIELDS} }
  }
`;

/** One post, with the others to read next. */
export const STORE_BLOG_POST: TypedDocumentNode<{ storeBlogPost: StoreBlogPost | null; storeBlogPosts: StoreBlogCard[] }, { slug: string }> = gql`
  query EcommStoreBlogPost($slug: String!) {
    storeBlogPost(slug: $slug) { ${BLOG_CARD_FIELDS} content_html seo_title seo_description }
    storeBlogPosts(limit: 4) { ${BLOG_CARD_FIELDS} }
  }
`;
