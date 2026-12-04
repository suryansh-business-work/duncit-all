import { gql } from '@apollo/client';
import { useBrandingImage } from './useBrandingImage';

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

/** Admin › Branding › Host card picture, or undefined when none is set. */
export function useHostCtaImage(): string | undefined {
  return useBrandingImage(HOST_CTA_IMAGE, 'home_host_cta_image_url');
}
