import { gql, type TypedDocumentNode } from '@apollo/client';

export type StoreBannerKind = 'STRIP' | 'PAGE';
export type StoreBannerPosition = 'TOP' | 'BOTTOM';
export type StoreBannerTheme = 'INK' | 'RED' | 'SAND' | 'LIGHT';
export type StoreBannerIcon = 'NONE' | 'GIFT' | 'OFFER' | 'DELIVERY' | 'MEGAPHONE' | 'STAR' | 'PAW' | 'INFO';

/** A strip above the header, or a banner on some pages, as the operator set it (Ecomm portal, Banners & strips). */
export interface StoreBanner {
  id: string;
  kind: StoreBannerKind;
  dismissible: boolean;
  theme: StoreBannerTheme;
  text: string;
  icon: StoreBannerIcon;
  link: string;
  link_label: string;
  terms_link: string;
  terms_label: string;
  animation: 'NONE' | 'MARQUEE' | 'PULSE';
  marquee_speed: 'SLOW' | 'NORMAL' | 'FAST';
  marquee_direction: 'LEFT' | 'RIGHT';
  pages: string[];
  position: StoreBannerPosition;
  style: 'PLAIN' | 'IMAGE';
  heading: string;
  body: string;
  image_url: string;
  mobile_image_url: string;
  dark_image_url: string;
  dark_mobile_image_url: string;
  image_alt: string;
}

export const STORE_BANNERS: TypedDocumentNode<{ storeBanners: StoreBanner[] }, Record<string, never>> = gql`
  query EcommStoreBanners {
    storeBanners {
      id
      kind
      dismissible
      theme
      text
      icon
      link
      link_label
      terms_link
      terms_label
      animation
      marquee_speed
      marquee_direction
      pages
      position
      style
      heading
      body
      image_url
      mobile_image_url
      dark_image_url
      dark_mobile_image_url
      image_alt
    }
  }
`;
