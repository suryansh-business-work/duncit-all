import { gql } from '@apollo/client';
import type { PodBannerStyle } from '../pod-promos-page/queries';

/** Server podBanner.schema.ts PodBannerSize / PodBannerEngine. */
export type PodBannerSize = 'PORTRAIT' | 'SQUARE' | 'STORY' | 'LANDSCAPE';
export type PodBannerEngine = 'TEMPLATE' | 'CUSTOM';

/** What a template banner was made from. */
export interface PodBannerTemplate {
  style: PodBannerStyle | null;
  background_asset_id: string | null;
  photo_asset_id: string | null;
  logo_asset_ids: string[];
  sticker_asset_id: string | null;
  headline: string;
  cta_text: string;
}

/** A banner as the list shows it. */
export interface PodBannerRow {
  id: string;
  name: string;
  pod_title: string;
  club_name: string;
  city_name: string;
  engine: PodBannerEngine;
  size: PodBannerSize;
  image_url: string;
  created_by_name: string;
  created_at: string | null;
}

/** One banner, everything the detail page shows. */
export interface PodBanner extends PodBannerRow {
  pod_id: string;
  pod_start: string;
  pod_url: string;
  width: number;
  height: number;
  template: PodBannerTemplate | null;
  design_json: string;
  asset_ids: string[];
  tracking_url: string;
  updated_by_name: string;
  updated_at: string | null;
}

/** A pod found from a link, with the words a banner may use. */
export interface PodBannerTarget {
  pod_id: string;
  title: string;
  club_name: string;
  city_name: string;
  weekday: string;
  date: string;
  time: string;
  place: string;
  price: string;
  photo_urls: string[];
}

export interface PodBannerTemplateUpdate {
  size: PodBannerSize;
  name: string | null;
  style: PodBannerStyle | null;
  background_asset_id: string | null;
  photo_asset_id: string | null;
  logo_asset_ids: string[];
  sticker_asset_id: string | null;
  headline: string | null;
  cta_text: string | null;
}

export interface PodBannerTemplateInput extends PodBannerTemplateUpdate {
  pod: string;
}

export const POD_BANNERS_TABLE = gql`
  query PodBannersTable($query: TableQueryInput) {
    podBannersTable(query: $query) {
      rows {
        id
        name
        pod_title
        club_name
        city_name
        engine
        size
        image_url
        created_by_name
        created_at
      }
      total
      page
      page_size
    }
  }
`;

export const POD_BANNER_FIELDS = gql`
  fragment PodBannerFields on PodBanner {
    id
    name
    pod_id
    pod_title
    pod_start
    club_name
    city_name
    pod_url
    engine
    size
    width
    height
    image_url
    template {
      style
      background_asset_id
      photo_asset_id
      logo_asset_ids
      sticker_asset_id
      headline
      cta_text
    }
    design_json
    asset_ids
    tracking_url
    created_by_name
    updated_by_name
    created_at
    updated_at
  }
`;

export const POD_BANNER = gql`
  query PodBanner($id: ID!) {
    podBanner(id: $id) {
      ...PodBannerFields
    }
  }
  ${POD_BANNER_FIELDS}
`;

export const POD_BANNER_TARGET = gql`
  query PodBannerTarget($link: String!) {
    podBannerTarget(link: $link) {
      pod_id
      title
      club_name
      city_name
      weekday
      date
      time
      place
      price
      photo_urls
    }
  }
`;

export const CREATE_POD_BANNER = gql`
  mutation CreatePodBanner($input: PodBannerTemplateInput!) {
    createPodBanner(input: $input) {
      ...PodBannerFields
    }
  }
  ${POD_BANNER_FIELDS}
`;

export const UPDATE_POD_BANNER = gql`
  mutation UpdatePodBanner($id: ID!, $input: PodBannerTemplateUpdate!) {
    updatePodBanner(id: $id, input: $input) {
      ...PodBannerFields
    }
  }
  ${POD_BANNER_FIELDS}
`;

export const DELETE_POD_BANNER = gql`
  mutation DeletePodBanner($id: ID!) {
    deletePodBanner(id: $id)
  }
`;
