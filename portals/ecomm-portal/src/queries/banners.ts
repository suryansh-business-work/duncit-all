import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreBanner as Banner, StoreBannerKind } from '@duncit/gql-types';

/** The values each of a banner's choices can take: the server refuses any other. */
interface BannerChoices {
  theme: 'INK' | 'RED' | 'SAND' | 'LIGHT';
  icon: 'NONE' | 'GIFT' | 'OFFER' | 'DELIVERY' | 'MEGAPHONE' | 'STAR' | 'PAW' | 'INFO';
  animation: 'NONE' | 'MARQUEE' | 'PULSE';
  marquee_speed: 'SLOW' | 'NORMAL' | 'FAST';
  marquee_direction: 'LEFT' | 'RIGHT';
  position: 'TOP' | 'BOTTOM';
  style: 'PLAIN' | 'IMAGE';
}

/** One of the pet store's own strips or page banners: never the Website portal's. */
export type StoreBanner = Omit<Banner, '__typename' | keyof BannerChoices> & BannerChoices;

export type { StoreBannerKind };

const BANNER_FIELDS = `
  id kind name sort_order is_active dismissible theme text icon link link_label terms_link terms_label
  animation marquee_speed marquee_direction pages position style heading body
  image_url mobile_image_url dark_image_url dark_mobile_image_url image_alt starts_at ends_at
`;

export const STORE_BANNERS: TypedDocumentNode<{ storeAdminBanners: StoreBanner[] }, { kind: StoreBannerKind }> = gql`
  query StoreAdminBanners($kind: StoreBannerKind!) {
    storeAdminBanners(kind: $kind) { ${BANNER_FIELDS} }
  }
`;

export const SAVE_BANNER = gql`
  mutation StoreSaveBanner($id: ID, $input: StoreBannerInput!) {
    storeSaveBanner(id: $id, input: $input) { ${BANNER_FIELDS} }
  }
`;

export const DELETE_BANNER = gql`
  mutation StoreDeleteBanner($id: ID!) {
    storeDeleteBanner(id: $id)
  }
`;

export const REORDER_BANNERS = gql`
  mutation StoreReorderBanners($ids: [ID!]!) {
    storeReorderBanners(ids: $ids)
  }
`;
