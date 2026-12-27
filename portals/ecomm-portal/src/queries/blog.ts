import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreBlogPost as BlogPost } from '@duncit/gql-types';

/** A post on the pet store's own blog: never a post of the marketing website. */
export type StoreBlogPost = Omit<BlogPost, '__typename'>;

const POST_FIELDS = `
  id title slug topic excerpt content_html image_url dark_image_url image_alt minutes
  is_active sort_order published_at updated_at seo_title seo_description
`;

export const STORE_BLOG_POSTS: TypedDocumentNode<{ storeAdminBlogPosts: StoreBlogPost[] }> = gql`
  query StoreAdminBlogPosts {
    storeAdminBlogPosts { ${POST_FIELDS} }
  }
`;

export const SAVE_BLOG_POST = gql`
  mutation StoreSaveBlogPost($id: ID, $input: StoreBlogPostInput!) {
    storeSaveBlogPost(id: $id, input: $input) { ${POST_FIELDS} }
  }
`;

export const DELETE_BLOG_POST = gql`
  mutation StoreDeleteBlogPost($id: ID!) {
    storeDeleteBlogPost(id: $id)
  }
`;

export const REORDER_BLOG_POSTS = gql`
  mutation StoreReorderBlogPosts($ids: [ID!]!) {
    storeReorderBlogPosts(ids: $ids)
  }
`;
