import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';

/**
 * Its own document, errors ignored: a server older than the field fails only
 * this query, and the host card draws without its picture.
 */
export const HOST_CTA_IMAGE = gql`
  query HomeHostCtaImage {
    branding {
      home_host_cta_image_url
    }
  }
`;

interface HostCtaImageData {
  branding?: { home_host_cta_image_url?: string | null } | null;
}

/** Admin › Branding › Host card picture, or undefined when none is set. */
export function useHostCtaImage(): string | undefined {
  const { data } = useQuery<HostCtaImageData>(HOST_CTA_IMAGE, { fetchPolicy: 'cache-first', errorPolicy: 'ignore' });
  return data?.branding?.home_host_cta_image_url?.trim() || undefined;
}
