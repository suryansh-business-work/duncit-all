import { gql, type TypedDocumentNode } from '@apollo/client';
import type { BannerKitValues } from '@duncit/forms/schemas';

/**
 * Banner Kit and Banners, for a venue owner or a host on mWeb — the same reads
 * and saves the Partner app's BannerKitPanel and PodBannersPanel and the native
 * app send. The server decides who may read and save.
 */

/** `BannerKit` as the API answers it: what the form edits, plus the photos it only suggests. */
export interface BannerKitData extends BannerKitValues {
  suggested_photos: readonly string[];
}

/** The venue's or the host's kit, with the record's id and the name the preview shows. */
export interface BannerKitRecord {
  id: string;
  name: string;
  banner_kit: BannerKitData;
}

const BANNER_KIT_FIELDS = `
  banner_kit {
    logo_url
    instagram_handle
    collab_opt_in
    photos {
      url
      caption
    }
    event_photos {
      url
      caption
    }
    tagline
    bio
    brand_color
    suggested_photos
  }
`;

/** The owner's own venue's kit (any status). */
export const OWNER_VENUE_BANNER_KIT: TypedDocumentNode<{ myVenue: BannerKitRecord | null }, { venue_id: string }> = gql`
  query MwebOwnerVenueBannerKit($venue_id: ID!) {
    myVenue(venue_id: $venue_id) {
      id
      name: venue_name
      ${BANNER_KIT_FIELDS}
    }
  }
`;

/** The signed-in host's own kit. */
export const OWNER_HOST_BANNER_KIT: TypedDocumentNode<{ myHost: BannerKitRecord | null }> = gql`
  query MwebOwnerHostBannerKit {
    myHost {
      id
      name: full_name
      ${BANNER_KIT_FIELDS}
    }
  }
`;

export const UPDATE_VENUE_BANNER_KIT: TypedDocumentNode<
  { updateVenueBannerKit: { id: string } },
  { venue_id: string; input: BannerKitValues }
> = gql`
  mutation MwebUpdateVenueBannerKit($venue_id: ID!, $input: BannerKitInput!) {
    updateVenueBannerKit(venue_id: $venue_id, input: $input) {
      id
    }
  }
`;

export const UPDATE_HOST_BANNER_KIT: TypedDocumentNode<
  { updateHostBannerKit: { id: string } },
  { host_id: string; input: BannerKitValues }
> = gql`
  mutation MwebUpdateHostBannerKit($host_id: ID!, $input: BannerKitInput!) {
    updateHostBannerKit(host_id: $host_id, input: $input) {
      id
    }
  }
`;

/** One upcoming pod worth a banner. */
export interface BannerPod {
  id: string;
  pod_title: string;
  pod_date_time: string;
}

/** The `podsTable` filter naming the partner's pods: a venue's, or a host's account id. */
export interface BannerPodsFilter {
  field: 'venue_id' | 'host_user_id';
  value: string;
}

interface TableQuery {
  page: number;
  page_size: number;
  sort_by: string;
  sort_dir: 'asc' | 'desc';
  filters: { field: string; op: 'eq'; value: string }[];
}

/** A partner's next pods, soonest first. */
export const BANNER_PODS: TypedDocumentNode<{ podsTable: { rows: BannerPod[] } }, { query: TableQuery }> = gql`
  query MwebBannerPods($query: TableQueryInput) {
    podsTable(query: $query, lifecycle: UPCOMING) {
      rows {
        id
        pod_title
        pod_date_time
      }
    }
  }
`;

export interface BannerSlide {
  url: string;
  kind: string;
}

/** Renders a pod's carousel slides from the pod and its venue's and host's kits. */
export const GENERATE_POD_BANNERS: TypedDocumentNode<
  { generatePodBanners: { run_id: string; style: string; slides: BannerSlide[] } },
  { pod_id: string }
> = gql`
  mutation MwebGeneratePodBanners($pod_id: ID!) {
    generatePodBanners(pod_id: $pod_id) {
      run_id
      style
      slides {
        url
        kind
      }
    }
  }
`;
