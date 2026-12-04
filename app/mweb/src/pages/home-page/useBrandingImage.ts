import { gql, type DocumentNode } from '@apollo/client';
import { useQuery } from '@apollo/client/react';

/**
 * Each Home card picture is its own document, errors ignored: a server older
 * than the field fails only that query, and the card draws without its picture.
 */
export const DISCOVER_CARD_IMAGE = gql`
  query HomeDiscoverCardImage {
    branding {
      home_discover_card_image_url
    }
  }
`;

export type CardImageField = 'home_host_cta_image_url' | 'home_discover_card_image_url';

interface CardImageData {
  branding?: Partial<Record<CardImageField, string | null>> | null;
}

/** One Branding picture URL, trimmed, or undefined when none is set (or the server cannot answer). */
export function useBrandingImage(query: DocumentNode, field: CardImageField): string | undefined {
  const { data } = useQuery<CardImageData>(query, { fetchPolicy: 'cache-first', errorPolicy: 'ignore' });
  return data?.branding?.[field]?.trim() || undefined;
}

/** Admin › Branding › the map behind "Discover pods near you", or undefined when none is set. */
export function useDiscoverCardImage(): string | undefined {
  return useBrandingImage(DISCOVER_CARD_IMAGE, 'home_discover_card_image_url');
}
