import { gql } from '@apollo/client';
import type { WebsiteBanner, WebsiteBannerFigures, WebsiteBannerKind, WebsiteBannerSite } from '@duncit/gql-types';

/** One banner as the table and its form read it (server: websiteBanners). */
export const WEBSITE_BANNERS = gql`
  query WebsiteBanners($kind: WebsiteBannerKind!, $days: Int) {
    websiteBanners(kind: $kind, days: $days) {
      id
      kind
      track_id
      name
      sites
      priority
      enabled
      dismissible
      theme
      link_url
      link_label
      text
      icon
      terms_url
      terms_label
      animation
      marquee_speed
      marquee_direction
      pages
      position
      style
      heading
      body
      image_desktop
      image_mobile
      image_alt
      figures {
        impressions
        clicks
        link_clicks
        terms_clicks
        dismissals
        ctr
      }
    }
  }
`;

/** The four websites and their pages, for the pickers. */
export const WEBSITE_BANNER_SITES = gql`
  query WebsiteBannerSites {
    websiteBannerSites {
      site
      name
      pages {
        path
        label
      }
    }
  }
`;

export const CREATE_WEBSITE_BANNER = gql`
  mutation WebsiteCreateBanner($input: WebsiteBannerInput!) {
    createWebsiteBanner(input: $input) {
      id
    }
  }
`;

export const UPDATE_WEBSITE_BANNER = gql`
  mutation WebsiteUpdateBanner($id: ID!, $input: WebsiteBannerInput!) {
    updateWebsiteBanner(id: $id, input: $input) {
      id
    }
  }
`;

export const SET_WEBSITE_BANNER_ENABLED = gql`
  mutation WebsiteSetBannerEnabled($id: ID!, $enabled: Boolean!) {
    setWebsiteBannerEnabled(id: $id, enabled: $enabled) {
      id
      enabled
    }
  }
`;

export const SET_WEBSITE_BANNER_PRIORITY = gql`
  mutation WebsiteSetBannerPriority($id: ID!, $priority: Int!) {
    setWebsiteBannerPriority(id: $id, priority: $priority) {
      id
      priority
    }
  }
`;

export const DELETE_WEBSITE_BANNER = gql`
  mutation WebsiteDeleteBanner($id: ID!) {
    deleteWebsiteBanner(id: $id)
  }
`;

export type BannerRow = Omit<WebsiteBanner, '__typename' | 'created_at' | 'updated_at' | 'figures'> & {
  figures?: Omit<WebsiteBannerFigures, '__typename'> | null;
};
export type BannerKind = WebsiteBannerKind;
export type BannerSite = Omit<WebsiteBannerSite, '__typename'>;

export interface WebsiteBannersData {
  websiteBanners: BannerRow[];
}

export interface WebsiteBannerSitesData {
  websiteBannerSites: BannerSite[];
}
